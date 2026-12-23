import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@talkienest_app_theme_mode';

export type AppThemeMode = 'light' | 'dark';

export async function loadAppThemeMode(): Promise<AppThemeMode> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw === 'dark' || raw === 'light') return raw;
  } catch {
    /* ignore */
  }
  return 'light';
}

export async function saveAppThemeMode(mode: AppThemeMode): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, mode);
  } catch {
    /* ignore */
  }
}
