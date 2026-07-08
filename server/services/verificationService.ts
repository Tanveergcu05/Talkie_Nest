import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import { getUserRowById } from './authService.js';

export interface PublicProfile {
  id: string;
  userId: string;
  displayName: string;
  gender: string;
  age: number;
  interests: string[];
  isVerified: boolean;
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
    avatarUri: row.avatar_uri || undefined,
  };
}

export async function submitVerification(
  userId: string,
  data: {
    phone: string;
    idCardBase64: string;
    selfieBase64: string;
  },
) {
  const phone = data.phone?.trim();
  const idCardBase64 = data.idCardBase64?.trim();
  const selfieBase64 = data.selfieBase64?.trim();

  if (!phone || phone.length < 10) throw new Error('Enter a valid phone number.');
  if (!idCardBase64) throw new Error('Upload a photo of your ID card.');
  if (!selfieBase64) throw new Error('Please upload a selfie.');

  if (useMemoryStore) {
    const user = memoryStore.submitVerification(userId, {
      phone, idCardBase64, selfieBase64,
    });
    return { isVerified: user.is_verified };
  }

  await query(
    `UPDATE users
     SET is_verified = TRUE,
         verification_phone = $2,
         verification_selfie = $3,
         avatar_uri = COALESCE(avatar_uri, $3)
     WHERE id = $1`,
    [userId, phone, selfieBase64],
  );

  return { isVerified: true };
}

export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  if (useMemoryStore) {
    const u = memoryStore.getUser(userId);
    return u ? toPublicProfile(u) : null;
  }

  const row = await getUserRowById(userId);
  if (!row) return null;
  const extra = row as typeof row & { is_verified?: boolean; avatar_uri?: string | null };
  return toPublicProfile({
    ...row,
    is_verified: extra.is_verified,
    avatar_uri: extra.avatar_uri,
  });
}
