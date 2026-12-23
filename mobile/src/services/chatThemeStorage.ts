import AsyncStorage from '@react-native-async-storage/async-storage';
import { AUTO_CHAT_THEME } from '../theme/chatThemes';

const KEY = '@talkienest_chat_theme_id';

export async function loadChatThemeId(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(KEY)) || AUTO_CHAT_THEME;
  } catch {
    return AUTO_CHAT_THEME;
  }
}

export async function saveChatThemeId(themeId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, themeId);
  } catch {
    // ignore
  }
}
