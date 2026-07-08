import { query } from '../db/pool.js';
import { signToken } from '../middleware/auth.js';
import { validateTalkieId, normalizeUserId, userIdKey } from '../utils/ids.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { validatePassword } from '../utils/passwordPolicy.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';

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
    avatarUri: extra.avatar_uri || undefined,
  };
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

  const idError = validateTalkieId(data.customUserId || '');
  if (idError) throw new Error(idError);
  const userId = normalizeUserId(data.customUserId!);

  const passwordHash = hashPassword(data.password);

  if (useMemoryStore) {
    const user = memoryStore.register({ ...data, passwordHash, customUserId: userId });
    const publicUser = toPublicUser(user as UserRow);
    const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
    return { token, user: publicUser };
  }

  const taken = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM users WHERE UPPER(user_id) = $1`,
    [userIdKey(userId)],
  );
  if (taken.rows[0]?.n > 0) {
    throw new Error('This Talkie ID is already taken. Please choose another.');
  }

  const result = await query<UserRow>(
    `INSERT INTO users (user_id, display_name, gender, age, interests, coins_balance, password_hash)
     VALUES ($1, $2, $3, $4, $5::jsonb, 0, $6)
     RETURNING id, user_id, display_name, gender, age, interests, coins_balance, has_purchased_coins, password_hash`,
    [userId, data.fullName, data.gender, data.age, JSON.stringify(data.interests), passwordHash],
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
    const publicUser = toPublicUser(user as UserRow);
    const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
    return { token, user: publicUser };
  }

  const result = await query<UserRow>(
    `SELECT id, user_id, display_name, gender, age, interests, coins_balance, has_purchased_coins, password_hash
     FROM users WHERE display_name = $1 ORDER BY created_at DESC LIMIT 1`,
    [displayName],
  );

  const user = result.rows[0];
  if (!user) throw new Error('User not found');
  if (!user.password_hash || !verifyPassword(password, user.password_hash)) {
    throw new Error('Invalid password');
  }

  const publicUser = toPublicUser(user);
  const token = signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
  return { token, user: publicUser };
}

export async function getUserById(id: string) {
  if (useMemoryStore) {
    const u = memoryStore.getUser(id);
    return u ? toPublicUser(u as UserRow) : null;
  }
  const result = await query<UserRow>(
    `SELECT id, user_id, display_name, gender, age, interests, coins_balance FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0] ? toPublicUser(result.rows[0]) : null;
}

export async function getUserRowById(id: string) {
  if (useMemoryStore) return memoryStore.getUser(id) as UserRow | null;
  const result = await query<UserRow>(
    `SELECT id, user_id, display_name, gender, age, interests, coins_balance FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
}
