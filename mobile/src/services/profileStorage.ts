import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@talkienest_profile_';

export interface LocalProfileExtras {
  avatarUri?: string;
  interests?: string[];
  isVerified?: boolean;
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

export async function saveLocalProfile(userId: string, data: LocalProfileExtras): Promise<void> {
  const existing = await getLocalProfile(userId);
  await AsyncStorage.setItem(`${KEY_PREFIX}${userId}`, JSON.stringify({ ...existing, ...data }));
}
