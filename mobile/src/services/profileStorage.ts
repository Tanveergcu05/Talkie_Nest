import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@talkienest_profile_';

/** Offline cache mirrors server profile fields — server is source of truth when present. */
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
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as LocalProfileExtras;
  } catch {
    return {};
  }
}

/**
 * Merge server snapshot into local cache.
 * Never wipe a saved avatar with an empty server value — photo stays until user changes it.
 */
export async function syncLocalProfileFromServer(
  userId: string,
  server: LocalProfileExtras,
): Promise<void> {
  const prev = await getLocalProfile(userId);
  const snapshot: LocalProfileExtras = {
    avatarUri: server.avatarUri || prev.avatarUri,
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
