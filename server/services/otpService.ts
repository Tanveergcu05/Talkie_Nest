import crypto from 'crypto';
import { query } from '../db/pool.js';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import { allowDevOtpBypass } from '../config/devBypass.js';
import { isFirebaseAdminReady, verifyFirebaseIdToken } from './firebaseAdmin.js';
import { normalizePakistanPhone } from '../utils/pakistanPhone.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 45 * 1000;

/** Must match Firebase Console test numbers + mobile FIREBASE_TEST_PHONES. */
export const FIREBASE_TEST_PHONE_CODES: Record<string, string> = {
  '+15555550100': '123456',
  '+923001234567': '123456',
};

type OtpRecord = {
  phone: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  createdAt: number;
};

const memoryOtps = new Map<string, OtpRecord>();

export type OtpProvider = 'firebase' | 'twilio' | 'dev';

export function getOtpProvider(): OtpProvider {
  const raw = env.otpProvider;
  if (raw === 'twilio' || raw === 'dev' || raw === 'firebase') return raw;
  return 'firebase';
}

/** Exported for tests — PK 03 / 3 / 92 / 0092 plus other E.164. */
export function normalizePhone(raw: string): string {
  const pk = normalizePakistanPhone(raw);
  if (pk) return pk;

  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  let digits = cleaned.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  digits = digits.replace(/\D/g, '');

  // Other E.164: keep +digits if already international-looking
  const loose = cleaned.replace(/[^\d+]/g, '');
  if (loose.startsWith('+') && /^\+\d{10,15}$/.test(loose)) return loose;
  if (/^\d{10,15}$/.test(digits)) return `+${digits}`;
  return loose;
}

function validatePhone(phone: string): string {
  const normalized = normalizePhone(phone);
  // Prefer Pakistan mobiles; still allow other +E.164 for Firebase test numbers
  if (/^\+923\d{9}$/.test(normalized)) return normalized;
  if (/^\+1\d{10}$/.test(normalized)) return normalized; // Firebase test US numbers
  if (/^\+\d{10,15}$/.test(normalized)) return normalized;
  throw new Error('Enter a valid Pakistan number: +923001234567 or 03001234567');
}

function phonesMatch(a: string, b: string): boolean {
  const na = normalizePhone(a).replace(/^\+/, '');
  const nb = normalizePhone(b).replace(/^\+/, '');
  return na.length > 0 && na === nb;
}

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

function generateCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

/** Local/dev only: on-screen OTP. Never true when NODE_ENV is production. */
export function otpDevFallbackAllowed(): boolean {
  return env.nodeEnv !== 'production' && process.env.NODE_ENV !== 'production';
}

function includeOtpDevCode(channel: string): boolean {
  return channel === 'dev' && otpDevFallbackAllowed();
}

function otpCodeForPhone(phone: string): string {
  if (env.nodeEnv !== 'production') {
    const known = FIREBASE_TEST_PHONE_CODES[phone];
    if (known) return known;
  }
  return generateCode();
}

async function deliverTwilioOtp(phone: string, code: string): Promise<{ delivered: boolean; channel: string }> {
  const sid = process.env.TWILIO_ACCOUNT_SID || '';
  const token = process.env.TWILIO_AUTH_TOKEN || '';
  const from = process.env.TWILIO_FROM_NUMBER || '';

  if (sid && token && from) {
    const body = new URLSearchParams({
      To: phone.startsWith('+') ? phone : `+${phone}`,
      From: from,
      Body: `Your TalkieNest verification code is ${code}. It expires in 10 minutes.`,
    });
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      },
    );
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(text || 'Could not send SMS. Try again.');
    }
    return { delivered: true, channel: 'sms' };
  }

  if (!otpDevFallbackAllowed()) {
    throw new Error('Phone verification is being set up. Please try again later.');
  }

  logger.info({ phone, channel: 'dev' }, 'OTP SMS not configured; using local-dev channel');
  return { delivered: false, channel: 'dev' };
}

async function setPendingPhone(userId: string, phone: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.setVerificationPhonePending?.(userId, phone);
    return;
  }
  await query(
    `UPDATE users
     SET verification_phone = $2,
         verification_phone_verified_at = NULL
     WHERE id = $1`,
    [userId, phone],
  );
}

async function markPhoneVerified(userId: string, phone: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.markPhoneVerified?.(userId, phone);
    return;
  }
  await query(
    `UPDATE users
     SET verification_phone = $2,
         verification_phone_verified_at = NOW()
     WHERE id = $1`,
    [userId, phone],
  );
}

async function getPendingPhone(userId: string): Promise<string | null> {
  if (useMemoryStore) {
    const u = memoryStore.getUser(userId) as { verification_phone?: string | null } | undefined;
    return u?.verification_phone ?? null;
  }
  const result = await query<{ verification_phone: string | null }>(
    'SELECT verification_phone FROM users WHERE id = $1',
    [userId],
  );
  return result.rows[0]?.verification_phone ?? null;
}

/** Exported for tests. Local/dev uses on-screen OTP; Play Store uses Firebase SMS. */
export function resolveSendProvider(): OtpProvider {
  const provider = getOtpProvider();
  if (provider === 'twilio' || provider === 'dev') return provider;

  if (env.nodeEnv === 'production') return 'firebase';

  // Admin JSON is often present locally while Firebase Phone Auth is not enabled,
  // which made the app show “Phone verification is temporarily unavailable”.
  // Opt in to device SMS with OTP_USE_DEVICE_FIREBASE=1.
  if (process.env.OTP_USE_DEVICE_FIREBASE === '1' || process.env.OTP_USE_DEVICE_FIREBASE === 'true') {
    return isFirebaseAdminReady() ? 'firebase' : 'dev';
  }
  return 'dev';
}

/**
 * Start phone verification.
 * - firebase: client sends SMS via Firebase Phone Auth; server only stores pending phone
 * - twilio/dev: server generates + delivers OTP code
 */
export async function sendVerificationOtp(userId: string, phoneRaw: string) {
  const phone = validatePhone(phoneRaw);
  const provider = resolveSendProvider();

  // Firebase path — SMS is sent on the device; we only register the intended phone
  if (provider === 'firebase') {
    if (!isFirebaseAdminReady() && env.nodeEnv === 'production') {
      throw new Error('Phone verification is being set up. Please try again later.');
    }
    await setPendingPhone(userId, phone);
    return {
      ok: true,
      provider: 'firebase' as const,
      phone,
      expiresInSec: Math.floor(OTP_TTL_MS / 1000),
      firebaseReady: isFirebaseAdminReady(),
    };
  }

  const now = Date.now();

  if (useMemoryStore) {
    const existing = memoryOtps.get(userId);
    if (existing && now - existing.createdAt < RESEND_COOLDOWN_MS) {
      throw new Error('Please wait a moment before requesting another code.');
    }
    const code = otpCodeForPhone(phone);
    memoryOtps.set(userId, {
      phone,
      codeHash: hashCode(code),
      expiresAt: now + OTP_TTL_MS,
      attempts: 0,
      createdAt: now,
    });
    memoryStore.setVerificationPhonePending?.(userId, phone);
    const delivery = await deliverTwilioOtp(phone, code);
    return {
      ok: true,
      provider: delivery.channel === 'sms' ? ('twilio' as const) : ('dev' as const),
      phone,
      expiresInSec: Math.floor(OTP_TTL_MS / 1000),
      ...(includeOtpDevCode(delivery.channel) ? { devCode: code } : {}),
    };
  }

  const prev = await query<{ created_at: string }>(
    'SELECT created_at FROM verification_otps WHERE user_id = $1',
    [userId],
  );
  if (prev.rows[0]) {
    const created = new Date(prev.rows[0].created_at).getTime();
    if (now - created < RESEND_COOLDOWN_MS) {
      throw new Error('Please wait a moment before requesting another code.');
    }
  }

  const code = otpCodeForPhone(phone);
  await query(
    `INSERT INTO verification_otps (user_id, phone, code_hash, expires_at, attempts, created_at)
     VALUES ($1, $2, $3, $4, 0, NOW())
     ON CONFLICT (user_id) DO UPDATE
     SET phone = EXCLUDED.phone,
         code_hash = EXCLUDED.code_hash,
         expires_at = EXCLUDED.expires_at,
         attempts = 0,
         created_at = NOW()`,
    [userId, phone, hashCode(code), new Date(now + OTP_TTL_MS).toISOString()],
  );

  await setPendingPhone(userId, phone);

  const delivery = await deliverTwilioOtp(phone, code);
  return {
    ok: true,
    provider: delivery.channel === 'sms' ? ('twilio' as const) : ('dev' as const),
    phone,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    ...(includeOtpDevCode(delivery.channel) ? { devCode: code } : {}),
  };
}

/** Confirm classic server OTP (twilio/dev). */
export async function confirmVerificationOtp(userId: string, codeRaw: string) {
  // Must match send: local/dev uses on-screen codes even when OTP_PROVIDER=firebase
  // and Admin JSON is present. The old check blocked Verify OTP with
  // "Use Firebase phone verification for this app build."
  if (resolveSendProvider() === 'firebase' && isFirebaseAdminReady()) {
    throw new Error('Use Firebase phone verification for this app build.');
  }

  const code = String(codeRaw || '').trim();
  if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code.');

  const now = Date.now();
  const codeHash = hashCode(code);

  if (useMemoryStore) {
    const rec = memoryOtps.get(userId);
    if (!rec) throw new Error('Request a code first.');
    if (rec.expiresAt < now) {
      memoryOtps.delete(userId);
      throw new Error('Code expired. Request a new one.');
    }
    if (rec.attempts >= MAX_ATTEMPTS) {
      memoryOtps.delete(userId);
      throw new Error('Too many wrong attempts. Request a new code.');
    }
    if (rec.codeHash !== codeHash) {
      rec.attempts += 1;
      throw new Error('Wrong code. Please try again.');
    }
    memoryOtps.delete(userId);
    await markPhoneVerified(userId, rec.phone);
    return { ok: true, phone: rec.phone, phoneVerified: true, provider: getOtpProvider() };
  }

  const result = await query<{
    phone: string;
    code_hash: string;
    expires_at: string;
    attempts: number;
  }>(
    'SELECT phone, code_hash, expires_at, attempts FROM verification_otps WHERE user_id = $1',
    [userId],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Request a code first.');
  if (new Date(row.expires_at).getTime() < now) {
    await query('DELETE FROM verification_otps WHERE user_id = $1', [userId]);
    throw new Error('Code expired. Request a new one.');
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    await query('DELETE FROM verification_otps WHERE user_id = $1', [userId]);
    throw new Error('Too many wrong attempts. Request a new code.');
  }
  if (row.code_hash !== codeHash) {
    await query(
      'UPDATE verification_otps SET attempts = attempts + 1 WHERE user_id = $1',
      [userId],
    );
    throw new Error('Wrong code. Please try again.');
  }

  await query('DELETE FROM verification_otps WHERE user_id = $1', [userId]);
  await markPhoneVerified(userId, row.phone);

  return { ok: true, phone: row.phone, phoneVerified: true, provider: getOtpProvider() };
}

/**
 * Confirm Firebase Phone Auth: client verifies SMS with Firebase, then sends ID token.
 */
export async function confirmFirebasePhoneAuth(userId: string, idToken: string) {
  const decoded = await verifyFirebaseIdToken(idToken);
  const firebasePhone = decoded.phone_number ? validatePhone(decoded.phone_number) : '';
  if (!firebasePhone) {
    throw new Error('Firebase token has no verified phone number.');
  }

  const pending = await getPendingPhone(userId);
  if (pending && !phonesMatch(pending, firebasePhone)) {
    throw new Error('Phone number does not match the one you started with.');
  }

  await markPhoneVerified(userId, firebasePhone);
  return {
    ok: true,
    phone: firebasePhone,
    phoneVerified: true,
    provider: 'firebase' as const,
  };
}

/**
 * Local/dev only: confirm Firebase Console test phone numbers without device SMS.
 * Used when native Phone Auth is flaky on Windows/dev builds.
 */
export async function confirmFirebaseTestPhone(userId: string, phoneRaw: string, codeRaw: string) {
  if (!allowDevOtpBypass()) {
    throw new Error('Test phone confirm is not available.');
  }

  const phone = validatePhone(phoneRaw);
  const code = String(codeRaw || '').trim();
  const expected = FIREBASE_TEST_PHONE_CODES[phone];
  if (!expected) {
    throw new Error('This phone is not a registered Firebase test number.');
  }
  if (code !== expected) {
    throw new Error('Wrong code. Please try again.');
  }

  const pending = await getPendingPhone(userId);
  if (pending && !phonesMatch(pending, phone)) {
    throw new Error('Phone number does not match the one you started with.');
  }

  await markPhoneVerified(userId, phone);
  return {
    ok: true,
    phone,
    phoneVerified: true,
    provider: 'firebase' as const,
  };
}

export async function isPhoneVerified(userId: string): Promise<{
  verified: boolean;
  phone: string | null;
  provider: OtpProvider;
  firebaseReady: boolean;
}> {
  const provider = getOtpProvider();
  const firebaseReady = isFirebaseAdminReady();

  if (useMemoryStore) {
    const u = memoryStore.getUser(userId) as {
      verification_phone?: string | null;
      verification_phone_verified_at?: string | null;
    } | undefined;
    return {
      verified: !!(u?.verification_phone_verified_at && u?.verification_phone),
      phone: u?.verification_phone ?? null,
      provider,
      firebaseReady,
    };
  }
  const result = await query<{ verification_phone: string | null; verification_phone_verified_at: string | null }>(
    'SELECT verification_phone, verification_phone_verified_at FROM users WHERE id = $1',
    [userId],
  );
  const row = result.rows[0];
  return {
    verified: !!(row?.verification_phone_verified_at && row?.verification_phone),
    phone: row?.verification_phone ?? null,
    provider,
    firebaseReady,
  };
}
