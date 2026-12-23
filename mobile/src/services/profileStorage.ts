import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile } from '../types';
import { clearAllChatHistory } from './chatHistoryService';
import { clearAllUnread } from './unreadService';

const KEY_PREFIX = '@talkienest_profile_';

const LAST_USER_KEY = '@talkienest_last_user';

async function readLastUser(): Promise<UserProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(LAST_USER_KEY);
    return raw ? JSON.parse(raw) as UserProfile : null;
  } catch {
    return null;
  }
}

/** The person to show when the app starts without internet. Only meaningful while a login is stored. */
export const getOfflineUser = readLastUser;

/** Remembers who uses the app. Saved chats of another account on this phone are removed. */
export async function rememberUser(profile: UserProfile): Promise<void> {
  const last = await readLastUser();
  if (last?.id && profile.id && last.id !== profile.id) {
    await clearAllChatHistory();
    await clearAllUnread();
  }
  await AsyncStorage.setItem(LAST_USER_KEY, JSON.stringify(profile));
}

/** Signed out: only the account's id stays, to tell whether the saved chats belong to the next person. */
export async function forgetUser(): Promise<void> {
  const last = await readLastUser();
  if (last) await AsyncStorage.setItem(LAST_USER_KEY, JSON.stringify({ id: last.id }));
}

/** Offline cache mirrors server profile fields — server is source of truth when present. */
export interface LocalProfileExtras {
  avatarUri?: string;
  interests?: string[];
  isVerified?: boolean;
  verificationStatus?: 'pending' | 'approved' | 'rejected' | null;
  syncedAt?: string;
}

/** A new photo that has not reached the server is still kept as data. */
export function unsentPhoto(local: LocalProfileExtras): string | undefined {
  return local.avatarUri?.startsWith('data:') ? local.avatarUri : undefined;
}

export async function getLocalProfile(userId: string): Promise<LocalProfileExtras> {
  try {
    const raw = await AsyncStorage.getItem(`${KEY_PREFIX}${userId}`);
    if (!raw) return {};
    return JSON.parse(raw) as LocalProfileExtras;
  } catch {
    return {};
  }
}

/**
 * Merge server snapshot into local cache.
 * A photo that could not be sent yet stays; one that the server no longer has goes.
 */
export async function syncLocalProfileFromServer(
  userId: string,
  server: LocalProfileExtras,
): Promise<void> {
  const prev = await getLocalProfile(userId);
  const snapshot: LocalProfileExtras = {
    avatarUri: server.avatarUri || unsentPhoto(prev),
    interests: server.interests?.length ? server.interests : prev.interests,
    isVerified: server.isVerified ?? prev.isVerified,
    verificationStatus:
      server.verificationStatus !== undefined
        ? server.verificationStatus
        : (prev.verificationStatus ?? null),
    syncedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(`${KEY_PREFIX}${userId}`, JSON.stringify(snapshot));
}

/** Persist after a successful server save — merges with existing local fields. */
export async function saveLocalProfile(userId: string, data: LocalProfileExtras): Promise<void> {
  const prev = await getLocalProfile(userId);
  const snapshot: LocalProfileExtras = {
    ...prev,
    ...data,
    // Explicit undefined must not erase a known avatar
    avatarUri: data.avatarUri !== undefined ? data.avatarUri : prev.avatarUri,
    syncedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(`${KEY_PREFIX}${userId}`, JSON.stringify(snapshot));
}

export async function clearLocalProfile(userId: string): Promise<void> {
  await AsyncStorage.removeItem(`${KEY_PREFIX}${userId}`);
}
