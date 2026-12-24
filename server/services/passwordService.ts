import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { tokenFor } from '../middleware/auth.js';
import { getRedis } from '../redis/client.js';
import { getIo } from '../sockets/io.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import { talkieIdLookupKeys } from '../utils/ids.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { validatePassword } from '../utils/passwordPolicy.js';
import { getRestrictionMessage, isUserFlagged } from './accountService.js';
import { getUserById } from './authService.js';
import {
  deliverTwilioOtp, generateCode, hashCode, phoneFromFirebaseToken, resolveSendProvider, validatePhone,
} from './otpService.js';
import { userRoom } from './presenceService.js';

const CODE_TTL_SEC = 10 * 60;
const RESEND_COOLDOWN_SEC = 45;
const MAX_ATTEMPTS = 5;
const RESET_TOKEN_TTL_SEC = 15 * 60;
const RESET_INVALID_MESSAGE = 'This password reset is invalid or has expired. Start again.';
/** Not the login secret, so a reset token can never be used as a login. */
const RESET_SECRET = `${env.jwtSecret}:password-reset`;

interface PhoneAccount { id: string; user_id: string; display_name: string }

async function accountsWithPhone(phone: string): Promise<PhoneAccount[]> {
  if (useMemoryStore) return memoryStore.findByVerifiedPhone(phone);
  const result = await query<PhoneAccount>(
    `SELECT id, user_id, display_name FROM users
     WHERE verification_phone = $1 AND verification_phone_verified_at IS NOT NULL
     ORDER BY created_at DESC LIMIT 10`,
    [phone],
  );
  return result.rows;
}

/**
 * Saves the password, ends every login on every phone, and returns a new login.
 * Notifications stop too: a lost phone must not keep showing messages.
 */
async function savePassword(userId: string, newPassword: string) {
  const passwordHash = hashPassword(newPassword);
  const row = useMemoryStore
    ? memoryStore.setPassword(userId, passwordHash)
    : (await query<{ id: string; user_id: string; display_name: string; token_version: number }>(
      `UPDATE users SET password_hash = $2, token_version = token_version + 1, push_token = NULL
       WHERE id = $1 RETURNING id, user_id, display_name, token_version`,
      [userId, passwordHash],
    )).rows[0];
  if (!row) throw new Error('User not found');

  const io = getIo();
  if (io) {
    io.to(userRoom(userId)).emit('session_ended', { message: 'Your password was changed. Please sign in again.' });
    io.in(userRoom(userId)).disconnectSockets(true);
  }
  return { token: tokenFor(row), user: await getUserById(userId) };
}

function requireValidPassword(password: string): void {
  const problem = validatePassword(password);
  if (problem) throw new Error(problem);
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string) {
  const stored = useMemoryStore
    ? memoryStore.getUser(userId)?.password_hash
    : (await query<{ password_hash: string | null }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [userId],
    )).rows[0]?.password_hash;
  if (!stored || !currentPassword || !verifyPassword(currentPassword, stored)) {
    throw new Error('Current password is wrong');
  }
  requireValidPassword(newPassword);
  return savePassword(userId, newPassword);
}

interface StoredCode { codeHash: string; expiresAt: number; attempts: number; createdAt: number }
const memoryCodes = new Map<string, StoredCode>();
const codeKey = (phone: string) => `password-reset:${phone}`;

async function saveCode(phone: string, code: string): Promise<void> {
  if (useMemoryStore) {
    const last = memoryCodes.get(phone);
    if (last && Date.now() - last.createdAt < RESEND_COOLDOWN_SEC * 1000) {
      throw new Error('This code must be requested again after a moment. Please wait.');
    }
    memoryCodes.set(phone, {
      codeHash: hashCode(code), expiresAt: Date.now() + CODE_TTL_SEC * 1000, attempts: 0, createdAt: Date.now(),
    });
    return;
  }
  const redis = getRedis();
  if (!await redis.set(`${codeKey(phone)}:sent`, '1', 'EX', RESEND_COOLDOWN_SEC, 'NX')) {
    throw new Error('This code must be requested again after a moment. Please wait.');
  }
  await redis.multi()
    .set(codeKey(phone), hashCode(code), 'EX', CODE_TTL_SEC)
    .del(`${codeKey(phone)}:attempts`)
    .exec();
}

/** True once: a used code is gone, and so is one with too many wrong tries. */
async function useCode(phone: string, code: string): Promise<boolean> {
  if (useMemoryStore) {
    const stored = memoryCodes.get(phone);
    if (!stored || stored.expiresAt < Date.now() || ++stored.attempts > MAX_ATTEMPTS) return false;
    if (stored.codeHash !== hashCode(code)) return false;
    return memoryCodes.delete(phone);
  }
  const redis = getRedis();
  const attempts = await redis.incr(`${codeKey(phone)}:attempts`);
  await redis.expire(`${codeKey(phone)}:attempts`, CODE_TTL_SEC);
  if (attempts > MAX_ATTEMPTS) return false;
  const stored = await redis.get(codeKey(phone));
  if (!stored || !crypto.timingSafeEqual(Buffer.from(stored), Buffer.from(hashCode(code)))) return false;
  return await redis.del(codeKey(phone)) === 1;
}

const usedResets = new Map<string, number>();

/** True once per reset token: whoever finds it later cannot change the password again. */
async function useResetToken(id: string | undefined): Promise<boolean> {
  if (!id) return false;
  if (useMemoryStore) {
    for (const [used, until] of usedResets) if (until < Date.now()) usedResets.delete(used);
    if (usedResets.has(id)) return false;
    usedResets.set(id, Date.now() + RESET_TOKEN_TTL_SEC * 1000);
    return true;
  }
  return await getRedis().set(`password-reset:used:${id}`, '1', 'EX', RESET_TOKEN_TTL_SEC, 'NX') === 'OK';
}

/** The answer is the same whether or not an account uses the number. */
export async function startReset(phoneRaw: string) {
  const phone = validatePhone(phoneRaw);
  const provider = resolveSendProvider();
  if (provider === 'firebase') return { provider, phone };

  const code = generateCode();
  await saveCode(phone, code);
  if ((await accountsWithPhone(phone)).length > 0) await deliverTwilioOtp(phone, code);
  return { provider, phone, ...(env.showTestCodes ? { devCode: code } : {}) };
}

export async function verifyReset(proof: { phone?: string; code?: string; idToken?: string }) {
  let phone: string;
  if (proof.idToken) {
    phone = await phoneFromFirebaseToken(proof.idToken);
  } else {
    phone = validatePhone(String(proof.phone ?? ''));
    const code = String(proof.code ?? '').trim();
    if (!/^\d{6}$/.test(code) || !await useCode(phone, code)) {
      throw new Error('This code is invalid or has expired. Request a new one.');
    }
  }
  const accounts = await accountsWithPhone(phone);
  if (!accounts.length) {
    throw new Error('No account found with this verified phone number.');
  }
  return {
    resetToken: jwt.sign({ phone }, RESET_SECRET, { expiresIn: RESET_TOKEN_TTL_SEC, jwtid: crypto.randomUUID() }),
    accounts: accounts.map((a) => ({ userId: a.user_id, displayName: a.display_name })),
  };
}

export async function finishReset(resetToken: string, talkieId: string, newPassword: string) {
  let phone: string;
  let tokenId: string | undefined;
  try {
    ({ phone, jti: tokenId } = jwt.verify(resetToken, RESET_SECRET) as { phone: string; jti?: string });
  } catch {
    throw new Error(RESET_INVALID_MESSAGE);
  }
  requireValidPassword(newPassword);
  const ids = new Set(talkieIdLookupKeys(talkieId));
  const account = (await accountsWithPhone(phone)).find((a) => ids.has(a.user_id.toUpperCase()));
  if (!account) throw new Error('Account not found for this phone number.');
  if (await isUserFlagged(account.id)) throw new Error(await getRestrictionMessage(account.id));
  if (!await useResetToken(tokenId)) throw new Error(RESET_INVALID_MESSAGE);
  return savePassword(account.id, newPassword);
}
