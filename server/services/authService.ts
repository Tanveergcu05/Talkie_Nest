import { query } from '../db/pool.js';
import { tokenFor } from '../middleware/auth.js';
import { validateTalkieId, normalizeUserId, userIdKey, formatSequentialUserId, talkieIdLookupKeys } from '../utils/ids.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { normalizePhone } from '../utils/phone.js';
import { validatePassword } from '../utils/passwordPolicy.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import { getRestrictionMessage, isUserFlagged } from './accountService.js';
import { looksLikePhoneNumber } from '../utils/contactFilter.js';
import { hasAbuse } from '../utils/contentModeration.js';
import { claimUpload, saveDataUri } from './mediaStorage.js';
import { isPhotoAllowed, PHOTO_REFUSED_MESSAGE } from './photoModeration.js';
import { logger } from '../logging/logger.js';
import { sanitizeError } from '../logging/sanitize.js';
import { findInviter, UNKNOWN_CODE_MESSAGE, useReferralCode } from './referralService.js';
import { INVALID_CREDENTIALS, MAX_AGE, MIN_AGE } from '../constants/account.js';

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
  token_version?: number;
  display_name_changed_at?: string | Date | null;
  created_at?: string | Date | null;
}

/** Minimum days between display name changes. The first one, to correct the name from sign-up, is free. */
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
  const changedAt = row.display_name_changed_at ?? null;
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

function normalizeGender(gender: unknown): string {
  if (!gender || gender === 'Other') return 'Non-binary';
  if (gender !== 'Male' && gender !== 'Female' && gender !== 'Non-binary') {
    throw new Error('Gender must be Male, Female or Other');
  }
  return gender;
}

/** Strangers see the name and the Talkie ID, so a phone number there would go around the chat filter. */
function refusePhoneNumber(text: string, what: 'Display name' | 'Talkie ID'): void {
  if (looksLikePhoneNumber(text)) throw new Error(`${what} must not contain a phone number, for your safety.`);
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

function validateAge(raw: unknown): number {
  const age = Number(raw);
  if (raw === null || raw === '' || !Number.isInteger(age) || age < MIN_AGE || age > MAX_AGE) {
    throw new Error(`Age must be between ${MIN_AGE} and ${MAX_AGE}`);
  }
  return age;
}

/** Checked when no account matches, so a wrong name takes as long as a wrong password. */
const DUMMY_HASH = hashPassword('no-such-account');

export async function registerUser(data: {
  fullName: string;
  age: number;
  gender: string;
  interests: string[];
  password: string;
  customUserId?: string;
  /** A friend's invite code. */
  inviteCode?: string;
}) {
  const passwordError = validatePassword(data.password);
  if (passwordError) throw new Error(passwordError);

  const age = validateAge(data.age);
  data = { ...data, fullName: validateDisplayName(data.fullName), interests: validateInterests(data.interests) };
  refusePhoneNumber(data.fullName, 'Display name');
  const customUserId = data.customUserId == null ? undefined : String(data.customUserId).trim() || undefined;
  if (customUserId) refusePhoneNumber(customUserId, 'Talkie ID');
  const gender = normalizeGender(data.gender);
  const passwordHash = hashPassword(data.password);

  if (useMemoryStore) {
    const user = memoryStore.register({
      ...data,
      age,
      gender,
      passwordHash,
      customUserId,
    });
    const publicUser = toPublicUser(user as UserRow);
    const token = tokenFor(user);
    return { token, user: publicUser };
  }

  const hasInvite = !!data.inviteCode?.trim();
  if (hasInvite && !await findInviter(data.inviteCode)) throw new Error(UNKNOWN_CODE_MESSAGE);

  const userId = await resolveRegistrationUserId(gender, customUserId);

  const result = await query<UserRow>(
    `INSERT INTO users (user_id, display_name, gender, age, interests, coins_balance, password_hash)
     VALUES ($1, $2, $3, $4, $5::jsonb, 0, $6)
     RETURNING id, user_id, display_name, gender, age, interests, coins_balance, has_purchased_coins, password_hash`,
    [userId, data.fullName, gender, age, JSON.stringify(data.interests), passwordHash],
  ).catch((err: { code?: string }) => {
    // Two people asked for the same ID in the same moment.
    if (err.code === '23505') throw new Error('This Talkie ID is already taken. Please choose another.');
    throw err;
  });
  const user = result.rows[0];
  if (hasInvite) {
    // The account exists now. They can enter the code again in Invite Friends.
    await useReferralCode(user.id, data.inviteCode).catch((err) => {
      logger.error({ err: sanitizeError(err) }, 'Invite code at sign-up failed');
    });
  }
  const publicUser = toPublicUser(user);
  const token = tokenFor(user);
  return { token, user: publicUser };
}

/** Login accepts a Talkie ID (with or without "@") or a verified phone number, never a display name. */
export async function loginUser(identifier: string, password: string) {
  if (!password) throw new Error('Password required');
  const idKeys = talkieIdLookupKeys(identifier);
  const phone = normalizePhone(identifier);

  if (useMemoryStore) {
    const user = memoryStore.login(identifier, password);
    if (await isUserFlagged(user.id)) throw new Error(await getRestrictionMessage(user.id));
    const publicUser = toPublicUser(user as UserRow);
    const token = tokenFor(user);
    return { token, user: publicUser };
  }

  // Several accounts can share one phone: the password picks the account.
  const result = await query<UserRow>(
    `SELECT id, user_id, display_name, gender, age, interests, coins_balance, has_purchased_coins, password_hash, token_version
     FROM users
     WHERE UPPER(user_id) = ANY($1::text[])
        OR (verification_phone = $2 AND verification_phone_verified_at IS NOT NULL)
     ORDER BY (UPPER(user_id) = ANY($1::text[])) DESC, created_at DESC
     LIMIT 25`,
    [idKeys, phone],
  );

  if (!result.rows.length) verifyPassword(password, DUMMY_HASH);
  const user = result.rows.find(
    (row) => !!row.password_hash && verifyPassword(password, row.password_hash),
  );
  if (!user) throw new Error(INVALID_CREDENTIALS);
  // Also ends a timed ban that is over.
  if (await isUserFlagged(user.id)) throw new Error(await getRestrictionMessage(user.id));

  const publicUser = toPublicUser(user);
  const token = tokenFor(user);
  return { token, user: publicUser };
}

const USER_SELECT = `id, user_id, display_name, gender, age, interests, coins_balance,
  has_purchased_coins, is_verified, verification_status, avatar_uri,
  display_name_changed_at, created_at, token_version`;

function validateDisplayName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name) throw new Error('Display name is required');
  if (name.length > 100) throw new Error('Display name must be 100 characters or less');
  if (hasAbuse(name)) throw new Error('This display name is not allowed. Please choose another.');
  return name;
}

function validateInterests(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new Error('Interests must be an array');
  if (raw.length > 5) throw new Error('Maximum 5 interests allowed');
  const interests = raw.map((i) => String(i).trim().slice(0, 40)).filter(Boolean);
  if (interests.some(hasAbuse)) throw new Error('An interest contains words that are not allowed');
  return interests;
}

function validateProfileUpdate(data: {
  displayName?: string;
  interests?: string[];
  age?: number;
  gender?: string;
  avatarUri?: string | null;
  userId?: string;
}) {
  if (data.displayName !== undefined) {
    data.displayName = validateDisplayName(data.displayName);
  }
  if (data.userId !== undefined) {
    data.userId = String(data.userId);
    const idError = validateTalkieId(data.userId);
    if (idError) throw new Error(idError);
    data.userId = normalizeUserId(data.userId);
  }
  if (data.interests !== undefined) {
    data.interests = validateInterests(data.interests);
  }
  if (data.age !== undefined) {
    data.age = validateAge(data.age);
  }
  if (data.gender !== undefined) {
    data.gender = normalizeGender(data.gender);
  }
  if (data.avatarUri !== undefined && data.avatarUri !== null) {
    const avatar = String(data.avatarUri).trim();
    // Align with client ~2MB binary (~2.7M base64 chars); still capped for DB TEXT safety
    if (avatar.length > 2_800_000) throw new Error('Profile photo is too large');
    if (avatar.startsWith('/media/')) {
      // The app sends the current photo back with other changes.
      delete data.avatarUri;
    } else if (avatar && !avatar.startsWith('data:image/')) {
      throw new Error('Profile photo must be a saved image (try picking again)');
    } else {
      data.avatarUri = avatar || null;
    }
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
  if (data.avatarUri?.startsWith('data:')) {
    if (!await isPhotoAllowed(data.avatarUri)) throw new Error(PHOTO_REFUSED_MESSAGE);
    data.avatarUri = await saveDataUri(id, data.avatarUri, 'image');
  }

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
      refusePhoneNumber(data.userId, 'Talkie ID');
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
      refusePhoneNumber(data.displayName, 'Display name');
      const daysLeft = daysLeftUntilNameChange(
        (currentRow as { display_name_changed_at?: string | Date | null }).display_name_changed_at,
      );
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
    const token = tokenFor(user);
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
  if (data.avatarUri) await claimUpload(id, data.avatarUri, 'image');

  const publicUser = toPublicUser(user);
  const token = tokenFor(user);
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
