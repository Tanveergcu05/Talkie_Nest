import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import { validateVerificationSubmission } from '../utils/validation.js';
import { isSealed, open, seal } from '../utils/secretBox.js';
import { isPhoneVerified } from './otpService.js';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | null;

export interface PublicProfile {
  id: string;
  userId: string;
  displayName: string;
  gender: string;
  age: number;
  interests: string[];
  isVerified: boolean;
  verificationStatus?: VerificationStatus;
  avatarUri?: string;
}

function toPublicProfile(row: {
  id: string;
  user_id: string;
  display_name: string;
  gender: string | null;
  age: number | null;
  interests: string[];
  is_verified?: boolean;
  verification_status?: string | null;
  avatar_uri?: string | null;
}): PublicProfile {
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    gender: row.gender || 'Non-binary',
    age: row.age || 24,
    interests: Array.isArray(row.interests) ? row.interests : [],
    isVerified: !!row.is_verified,
    verificationStatus: (row.verification_status as VerificationStatus) ?? null,
    avatarUri: row.avatar_uri || undefined,
  };
}

const DOC_COLUMNS = ['verification_id_card', 'verification_id_card_back', 'verification_selfie'] as const;
type DocRow = Record<(typeof DOC_COLUMNS)[number], string | null>;

/** The pictures an admin is about to check. Null once a decision was made. */
export async function getVerificationPictures(userId: string): Promise<DocRow | null> {
  if (useMemoryStore) {
    const u = memoryStore.getUser(userId);
    return u ? {
      verification_id_card: u.verification_id_card ?? null,
      verification_id_card_back: u.verification_id_card_back ?? null,
      verification_selfie: u.verification_selfie ?? null,
    } : null;
  }
  const result = await query<DocRow>(
    `SELECT ${DOC_COLUMNS.join(', ')} FROM users WHERE id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const read = (value: string | null) => (value && isSealed(value) ? open(value, userId) : value);
  return {
    verification_id_card: read(row.verification_id_card),
    verification_id_card_back: read(row.verification_id_card_back),
    verification_selfie: read(row.verification_selfie),
  };
}

/** Run at startup: pictures sent before encryption existed are encrypted in place. */
export async function sealStoredVerificationPictures(): Promise<number> {
  if (useMemoryStore) return 0;
  const pending = await query<{ id: string }>(
    `SELECT id FROM users WHERE ${DOC_COLUMNS.map((c) => `${c} LIKE 'data:%'`).join(' OR ')}`,
  );
  // One at a time: three pictures per person can be 10 MB.
  for (const { id } of pending.rows) {
    const row = (await query<DocRow>(`SELECT ${DOC_COLUMNS.join(', ')} FROM users WHERE id = $1`, [id])).rows[0];
    if (!row) continue;
    for (const column of DOC_COLUMNS) {
      const value = row[column];
      if (!value || isSealed(value)) continue;
      // The old value is compared so that a decision made meanwhile is not undone.
      await query(`UPDATE users SET ${column} = $2 WHERE id = $1 AND ${column} = $3`, [id, seal(value, id), value]);
    }
  }
  return pending.rows.length;
}

export async function submitVerification(
  userId: string,
  data: {
    phone: string;
    idCardBase64: string;
    idCardBackBase64: string;
    selfieBase64: string;
  },
) {
  const validated = validateVerificationSubmission(data);

  const phoneStatus = await isPhoneVerified(userId);
  if (!phoneStatus.verified) {
    throw new Error('Verify your phone number with the OTP code first.');
  }
  if (phoneStatus.phone && phoneStatus.phone.replace(/[^\d+]/g, '') !== validated.phone.replace(/[^\d+]/g, '')) {
    throw new Error('Use the same phone number you verified with OTP.');
  }

  if (useMemoryStore) {
    const user = memoryStore.submitVerification(userId, validated);
    return { isVerified: false, verificationStatus: user.verification_status as VerificationStatus };
  }

  const existing = await query<{ verification_status: string | null; is_verified: boolean }>(
    'SELECT verification_status, is_verified FROM users WHERE id = $1',
    [userId],
  );
  const row = existing.rows[0];
  if (!row) throw new Error('User not found');
  if (row.is_verified || row.verification_status === 'pending') {
    throw new Error(
      row.verification_status === 'pending'
        ? 'Your verification is already under review.'
        : 'Your account is already verified.',
    );
  }

  const phoneTaken = await query<{ id: string }>(
    `SELECT id FROM users
     WHERE verification_phone = $1 AND id != $2 AND verification_status IN ('pending', 'approved')`,
    [validated.phone, userId],
  );
  if (phoneTaken.rows.length > 0) {
    throw new Error('This phone number is already linked to another account.');
  }

  await query(
    `UPDATE users
     SET is_verified = FALSE,
         verification_status = 'pending',
         verification_phone = $2,
         verification_id_card = $3,
         verification_id_card_back = $4,
         verification_selfie = $5
     WHERE id = $1`,
    [
      userId,
      validated.phone,
      seal(validated.idCardBase64, userId),
      seal(validated.idCardBackBase64, userId),
      seal(validated.selfieBase64, userId),
    ],
  );

  return { isVerified: false, verificationStatus: 'pending' as const };
}

export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  if (useMemoryStore) {
    const u = memoryStore.getUser(userId);
    return u ? toPublicProfile(u) : null;
  }

  const result = await query<{
    id: string; user_id: string; display_name: string; gender: string | null;
    age: number | null; interests: string[]; is_verified: boolean;
    verification_status: string | null; avatar_uri: string | null;
  }>(
    `SELECT id, user_id, display_name, gender, age, interests, is_verified, verification_status, avatar_uri
     FROM users WHERE id = $1`,
    [userId],
  );
  const user = result.rows[0];
  return user ? toPublicProfile(user) : null;
}
