import { query } from '../db/pool.js';
import { signToken } from '../middleware/auth.js';
import { validateTalkieId, normalizeUserId, userIdKey, formatSequentialUserId, talkieIdLookupKeys } from '../utils/ids.js';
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
  display_name_changed_at?: string | Date | null;
  created_at?: string | Date | null;
}

/** Minimum days between display name changes. */
export const DISPLAY_NAME_CHANGE_COOLDOWN_DAYS = 60;

function daysLeftUntilNameChange(changedAt: string | Date | null | undefined): number {
  if (!changedAt) return 0;
  const t = changedAt instanceof Date ? changedAt.getTime() : Date.parse(String(changedAt));
  if (!Number.isFinite(t)) return 0;
  const elapsedMs = Date.now() - t;
  const cooldownMs = DISPLAY_NAME_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const leftMs = cooldownMs - elapsedMs;
  if (leftMs <= 0) return 0;
  return Math.ceil(leftMs / (24 * 60 * 60 * 1000));
}

function toPublicUser(row: UserRow) {
  const extra = row as UserRow & {
    welcome_bonus_claimed?: boolean;
    welcome_bonus_unlocked?: boolean;
    is_verified?: boolean;
    verification_status?: string | null;
    avatar_uri?: string | null;
  };
  const changedAt = row.display_name_changed_at ?? row.created_at ?? null;
  const changedIso = changedAt
    ? (changedAt instanceof Date ? changedAt.toISOString() : String(changedAt))
    : null;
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
    displayNameChangedAt: changedIso,
    displayNameChangeDaysLeft: daysLeftUntilNameChange(changedAt),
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
  has_purchased_coins, is_verified, verification_status, avatar_uri,
  display_name_changed_at, created_at`;

function validateProfileUpdate(data: {
  displayName?: string;
  interests?: string[];
  age?: number;
  gender?: string;
  avatarUri?: string | null;
  userId?: string;
}) {
  if (data.displayName !== undefined) {
    const name = data.displayName.trim();
    if (!name) throw new Error('Display name is required');
    if (name.length > 100) throw new Error('Display name must be 100 characters or less');
    data.displayName = name;
  }
  if (data.userId !== undefined) {
    const idError = validateTalkieId(data.userId);
    if (idError) throw new Error(idError);
    data.userId = normalizeUserId(data.userId);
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
    // Align with client ~2MB binary (~2.7M base64 chars); still capped for DB TEXT safety
    if (avatar.length > 2_800_000) throw new Error('Profile photo is too large');
    if (avatar && !avatar.startsWith('data:image/')) {
      throw new Error('Profile photo must be a saved image (try picking again)');
    }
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
    userId?: string;
  },
) {
  validateProfileUpdate(data);

  const currentRow = useMemoryStore
    ? memoryStore.getUser(id)
    : (await query<{
      user_id: string;
      display_name: string;
      display_name_changed_at: string | Date | null;
      created_at: string | Date | null;
    }>(
      `SELECT user_id, display_name, display_name_changed_at, created_at FROM users WHERE id = $1`,
      [id],
    )).rows[0];
  if (!currentRow) throw new Error('User not found');

  if (data.userId !== undefined) {
    const currentId = (currentRow as { user_id: string }).user_id;
    if (userIdKey(currentId) !== userIdKey(data.userId)) {
      if (await isUserIdTaken(data.userId)) {
        throw new Error('This Talkie ID is already taken. Please choose another.');
      }
    } else {
      // Same ID (case-insensitive) — keep canonical form only if changed
      data.userId = normalizeUserId(data.userId);
    }
  }

  let displayNameChanging = false;
  if (data.displayName !== undefined) {
    const currentName = String((currentRow as { display_name: string }).display_name || '').trim();
    if (data.displayName !== currentName) {
      const anchor = (currentRow as {
        display_name_changed_at?: string | Date | null;
        created_at?: string | Date | null;
      }).display_name_changed_at
        ?? (currentRow as { created_at?: string | Date | null }).created_at
        ?? null;
      const daysLeft = daysLeftUntilNameChange(anchor);
      if (daysLeft > 0) {
        throw new Error(
          `Display name can only be changed every ${DISPLAY_NAME_CHANGE_COOLDOWN_DAYS} days. Try again in ${daysLeft} day${daysLeft === 1 ? '' : 's'}.`,
        );
      }
      displayNameChanging = true;
    }
  }

  if (useMemoryStore) {
    const user = memoryStore.updateUserProfile(id, {
      ...data,
      ...(displayNameChanging ? { touchDisplayNameChangedAt: true } : {}),
    });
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
    if (displayNameChanging) {
      sets.push(`display_name_changed_at = NOW()`);
    }
  }
  if (data.userId !== undefined) {
    sets.push(`user_id = $${idx++}`);
    vals.push(data.userId);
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
            is_verified, avatar_uri, display_name_changed_at, created_at
     FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0] || null;
}

/** Lookup by Talkie / User ID (users.user_id), case-insensitive; tries gender-suffix variants. */
export async function getUserRowByTalkieId(talkieId: string) {
  const keys = talkieIdLookupKeys(talkieId);
  if (!keys.length) return null;
  if (useMemoryStore) {
    return (memoryStore.findByTalkieId(talkieId) as UserRow | null) || null;
  }
  const result = await query<UserRow & { is_verified?: boolean; avatar_uri?: string | null }>(
    `SELECT id, user_id, display_name, gender, age, interests, coins_balance,
            is_verified, avatar_uri
     FROM users WHERE UPPER(user_id) = ANY($1::text[])
     ORDER BY CASE WHEN UPPER(user_id) = $2 THEN 0 ELSE 1 END
     LIMIT 1`,
    [keys, keys[0]],
  );
  return result.rows[0] || null;
}

/** Exact display-name match (case-insensitive). May return several people. */
export async function findUsersByDisplayName(name: string) {
  const trimmed = name.trim();
  if (trimmed.length < 3) return [];
  if (useMemoryStore) {
    return (memoryStore.findByDisplayName(trimmed) as UserRow[]) || [];
  }
  const result = await query<UserRow & { is_verified?: boolean; avatar_uri?: string | null }>(
    `SELECT id, user_id, display_name, gender, age, interests, coins_balance,
            is_verified, avatar_uri
     FROM users WHERE LOWER(TRIM(display_name)) = LOWER($1)
     ORDER BY created_at DESC
     LIMIT 8`,
    [trimmed],
  );
  return result.rows;
}

export async function lookupUserByIdOrName(raw: string): Promise<{
  row: (UserRow & { is_verified?: boolean; avatar_uri?: string | null }) | null;
  candidates?: { displayName: string; userId: string }[];
}> {
  const byId = await getUserRowByTalkieId(raw);
  if (byId) return { row: byId };
  const byName = await findUsersByDisplayName(raw);
  if (byName.length === 1) return { row: byName[0] };
  if (byName.length > 1) {
    return {
      row: null,
      candidates: byName.map((u) => ({
        displayName: u.display_name,
        userId: u.user_id,
      })),
    };
  }
  return { row: null };
}
