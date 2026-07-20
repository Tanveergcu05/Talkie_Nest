import { query } from '../db/pool.js';
import { signToken } from '../middleware/auth.js';
import { validateTalkieId, normalizeUserId, userIdKey, formatSequentialUserId } from '../utils/ids.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { validatePassword } from '../utils/passwordPolicy.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import { ACCOUNT_RESTRICTED_MESSAGE } from './accountService.js';

export interface UserRow {
  id: string;
  user_id: string;
  display_name: string;
  gender: string | null;
  age: number | null;
  interests: string[];
  coins_balance: number;
  has_purchased_coins?: boolean;
  password_hash?: string | null;
}

function toPublicUser(row: UserRow) {
  const extra = row as UserRow & {
    welcome_bonus_claimed?: boolean;
    welcome_bonus_unlocked?: boolean;
    is_verified?: boolean;
    verification_status?: string | null;
    avatar_uri?: string | null;
  };
  return {
    id: row.id,
    userId: row.user_id,
    displayName: row.display_name,
    gender: row.gender || 'Non-binary',
    age: row.age || 24,
    interests: Array.isArray(row.interests) ? row.interests : [],
    coinsBalance: row.coins_balance,
    hasPurchasedCoins: row.has_purchased_coins ?? false,
    welcomeBonusClaimed: extra.welcome_bonus_claimed ?? false,
    welcomeBonusUnlocked: extra.welcome_bonus_unlocked ?? false,
    isVerified: extra.is_verified ?? false,
    verificationStatus: extra.verification_status ?? null,
    avatarUri: extra.avatar_uri || undefined,
  };
}

function normalizeGender(gender: string): string {
  if (!gender || gender === 'Other') return 'Non-binary';
  return gender;
}

async function isUserIdTaken(userId: string): Promise<boolean> {
  if (useMemoryStore) {
    return memoryStore.isUserIdTaken(userId);
  }
  const taken = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM users WHERE UPPER(user_id) = $1`,
    [userIdKey(userId)],
  );
  return (taken.rows[0]?.n ?? 0) > 0;
}

async function resolveRegistrationUserId(gender: string, customUserId?: string): Promise<string> {
  const trimmed = customUserId?.trim();
  if (trimmed) {
    const idError = validateTalkieId(trimmed);
    if (idError) throw new Error(idError);
    const userId = normalizeUserId(trimmed);
    if (await isUserIdTaken(userId)) {
      throw new Error('This Talkie ID is already taken. Please choose another.');
    }
    return userId;
  }

  const g = normalizeGender(gender);
  for (let attempt = 0; attempt < 20; attempt++) {
    const seq = Math.floor(Math.random() * 90000) + 10000;
    const candidate = formatSequentialUserId(seq, g);
    if (!(await isUserIdTaken(candidate))) return candidate;
  }
  throw new Error('Could not create a unique Talkie ID. Please try again.');
}

export async function registerUser(data: {
  fullName: string;
  age: number;
  gender: string;
  interests: string[];
  password: string;
  customUserId?: string;
}) {
  const passwordError = validatePassword(data.password);
  if (passwordError) throw new Error(passwordError);

  const gender = normalizeGender(data.gender);
  const passwordHash = hashPassword(data.password);

  if (useMemoryStore) {
    const user = memoryStore.register({
      ...data,
      gender,
      passwordHash,
      customUserId: data.customUserId?.trim() || undefined,
    });
    const publicUser = toPublicUser(user as UserRow);
    const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
    return { token, user: publicUser };
  }

  const userId = await resolveRegistrationUserId(gender, data.customUserId);

  const result = await query<UserRow>(
    `INSERT INTO users (user_id, display_name, gender, age, interests, coins_balance, password_hash)
     VALUES ($1, $2, $3, $4, $5::jsonb, 0, $6)
     RETURNING id, user_id, display_name, gender, age, interests, coins_balance, has_purchased_coins, password_hash`,
    [userId, data.fullName, gender, data.age, JSON.stringify(data.interests), passwordHash],
  );
  const user = result.rows[0];
  const publicUser = toPublicUser(user);
  const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
  return { token, user: publicUser };
}

export async function loginUser(displayName: string, password: string) {
  if (!password) throw new Error('Password required');

  if (useMemoryStore) {
    const user = memoryStore.login(displayName, password);
    if (user.is_flagged) throw new Error(ACCOUNT_RESTRICTED_MESSAGE);
    const publicUser = toPublicUser(user as UserRow);
    const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
    return { token, user: publicUser };
  }

  const result = await query<UserRow & { is_flagged?: boolean }>(
    `SELECT id, user_id, display_name, gender, age, interests, coins_balance, has_purchased_coins, password_hash, is_flagged
     FROM users WHERE display_name = $1 ORDER BY created_at DESC LIMIT 1`,
    [displayName],
  );

  const user = result.rows[0];
  if (!user) throw new Error('User not found');
  if (user.is_flagged) throw new Error(ACCOUNT_RESTRICTED_MESSAGE);
  if (!user.password_hash || !verifyPassword(password, user.password_hash)) {
    throw new Error('Invalid password');
  }

  const publicUser = toPublicUser(user);
  const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
  return { token, user: publicUser };
}

const USER_SELECT = `id, user_id, display_name, gender, age, interests, coins_balance,
  has_purchased_coins, is_verified, verification_status, avatar_uri`;

function validateProfileUpdate(data: {
  displayName?: string;
  interests?: string[];
  age?: number;
  gender?: string;
  avatarUri?: string | null;
}) {
  if (data.displayName !== undefined) {
    const name = data.displayName.trim();
    if (!name) throw new Error('Display name is required');
    if (name.length > 100) throw new Error('Display name must be 100 characters or less');
    data.displayName = name;
  }
  if (data.interests !== undefined) {
    if (!Array.isArray(data.interests)) throw new Error('Interests must be an array');
    if (data.interests.length > 5) throw new Error('Maximum 5 interests allowed');
    data.interests = data.interests.map((i) => String(i).trim()).filter(Boolean);
  }
  if (data.age !== undefined) {
    const age = Number(data.age);
    if (!Number.isFinite(age) || age < 13 || age > 120) {
      throw new Error('Age must be between 13 and 120');
    }
    data.age = Math.round(age);
  }
  if (data.gender !== undefined) {
    data.gender = normalizeGender(String(data.gender));
  }
  if (data.avatarUri !== undefined && data.avatarUri !== null) {
    const avatar = String(data.avatarUri).trim();
    if (avatar.length > 500_000) throw new Error('Profile photo is too large');
    data.avatarUri = avatar || null;
  }
}

export async function updateUserProfile(
  id: string,
  data: {
    displayName?: string;
    interests?: string[];
    age?: number;
    gender?: string;
    avatarUri?: string | null;
  },
) {
  validateProfileUpdate(data);

  if (useMemoryStore) {
    const user = memoryStore.updateUserProfile(id, data);
    if (!user) throw new Error('User not found');
    const publicUser = toPublicUser(user as UserRow);
    const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
    return { user: publicUser, token };
  }

  const sets: string[] = [];
  const vals: unknown[] = [];
  let idx = 1;

  if (data.displayName !== undefined) {
    sets.push(`display_name = $${idx++}`);
    vals.push(data.displayName);
  }
  if (data.interests !== undefined) {
    sets.push(`interests = $${idx++}::jsonb`);
    vals.push(JSON.stringify(data.interests));
  }
  if (data.age !== undefined) {
    sets.push(`age = $${idx++}`);
    vals.push(data.age);
  }
  if (data.gender !== undefined) {
    sets.push(`gender = $${idx++}`);
    vals.push(data.gender);
  }
  if (data.avatarUri !== undefined) {
    sets.push(`avatar_uri = $${idx++}`);
    vals.push(data.avatarUri);
  }

  if (sets.length === 0) throw new Error('No profile fields to update');

  vals.push(id);
  const result = await query<UserRow & { is_verified?: boolean; avatar_uri?: string | null }>(
    `UPDATE users SET ${sets.join(', ')} WHERE id = $${idx}
     RETURNING ${USER_SELECT}`,
    vals,
  );
  const user = result.rows[0];
  if (!user) throw new Error('User not found');

  const publicUser = toPublicUser(user);
  const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
  return { user: publicUser, token };
}

export async function getUserById(id: string) {
  if (useMemoryStore) {
    const u = memoryStore.getUser(id);
    return u ? toPublicUser(u as UserRow) : null;
  }
  const result = await query<UserRow & { is_verified?: boolean; avatar_uri?: string | null }>(
    `SELECT ${USER_SELECT} FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0] ? toPublicUser(result.rows[0]) : null;
}

export async function getUserRowById(id: string) {
  if (useMemoryStore) return memoryStore.getUser(id) as UserRow | null;
  const result = await query<UserRow & { is_verified?: boolean; avatar_uri?: string | null }>(
    `SELECT id, user_id, display_name, gender, age, interests, coins_balance,
            is_verified, avatar_uri
     FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
}
