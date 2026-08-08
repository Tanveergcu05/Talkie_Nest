import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChatTheme, DEFAULT_CHAT_THEME, getChatThemeById } from '../theme/chatThemes';

const KEY = '@talkienest_chat_theme_id';

export async function loadChatTheme(): Promise<ChatTheme> {
  try {
    const id = await AsyncStorage.getItem(KEY);
    return getChatThemeById(id);
  } catch {
    return DEFAULT_CHAT_THEME;
  }
}

export async function saveChatThemeId(themeId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, themeId);
  } catch {
    // ignore
  }
}
