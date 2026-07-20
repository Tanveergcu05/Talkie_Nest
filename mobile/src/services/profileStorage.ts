import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@talkienest_profile_';

/** Offline cache mirrors server profile fields — server is always the source of truth. */
export interface LocalProfileExtras {
  avatarUri?: string;
  interests?: string[];
  isVerified?: boolean;
  verificationStatus?: 'pending' | 'approved' | 'rejected' | null;
  syncedAt?: string;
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

/** Replace local cache with server snapshot (no stale merge). */
export async function syncLocalProfileFromServer(
  userId: string,
  server: LocalProfileExtras,
): Promise<void> {
  const snapshot: LocalProfileExtras = {
    avatarUri: server.avatarUri,
    interests: server.interests,
    isVerified: server.isVerified,
    verificationStatus: server.verificationStatus ?? null,
    syncedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(`${KEY_PREFIX}${userId}`, JSON.stringify(snapshot));
}

/** Persist after a successful server save — same shape as sync. */
export async function saveLocalProfile(userId: string, data: LocalProfileExtras): Promise<void> {
  await syncLocalProfileFromServer(userId, data);
}

export async function clearLocalProfile(userId: string): Promise<void> {
  await AsyncStorage.removeItem(`${KEY_PREFIX}${userId}`);
}
