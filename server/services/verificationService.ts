import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import { validateVerificationSubmission } from '../utils/validation.js';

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

export async function submitVerification(
  userId: string,
  data: { phone: string; idCardBase64: string; selfieBase64: string },
) {
  const validated = validateVerificationSubmission(data);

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
         verification_selfie = $4,
         avatar_uri = COALESCE(avatar_uri, $4)
     WHERE id = $1`,
    [userId, validated.phone, validated.idCardBase64, validated.selfieBase64],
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
