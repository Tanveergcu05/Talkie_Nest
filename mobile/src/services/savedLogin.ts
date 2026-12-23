import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';

interface SaveLoginModule {
  save(id: string, password: string): Promise<boolean>;
  pick(): Promise<{ id: string; password: string } | null>;
}

const native = requireOptionalNativeModule<SaveLoginModule>('SaveLogin');
const OFFERED_KEY = '@talkienest_login_save_offered';

/**
 * Offers to keep the login in the person's Google account.
 * A plain login asks only once for each Talkie ID; a new password always asks.
 */
export async function offerToSaveLogin(talkieId: string, password: string, isNewPassword: boolean): Promise<void> {
  if (!native || !talkieId) return;
  try {
    if (!isNewPassword && await AsyncStorage.getItem(OFFERED_KEY) === talkieId) return;
    await native.save(talkieId, password);
    await AsyncStorage.setItem(OFFERED_KEY, talkieId);
  } catch {
    // Saving is only a help: never let it stop a login.
  }
}

/** The login the person picks from the saved ones, if any. */
export async function pickSavedLogin(): Promise<{ id: string; password: string } | null> {
  const login = await native?.pick().catch(() => null);
  if (login) await AsyncStorage.setItem(OFFERED_KEY, login.id).catch(() => {});
  return login ?? null;
}
