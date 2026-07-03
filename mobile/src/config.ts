import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * API base URL for Gemini chat backend (web server.ts).
 * Auto-detects host from Expo manifest so physical phones work without
 * hardcoding LAN IP. Falls back to emulator/localhost defaults.
 */
const getDevHost = (): string | null => {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as any).manifest2?.extra?.expoClient?.hostUri ??
    (Constants as any).manifest?.debuggerHost;

  if (!hostUri || typeof hostUri !== 'string') {
    return null;
  }

  return hostUri.split(':')[0] || null;
};

const devHost = getDevHost();

export const API_BASE_URL = devHost
  ? `http://${devHost}:3000`
  : Platform.OS === 'android'
    ? 'http://10.0.2.2:3000'
    : 'http://localhost:3000';

export const CHAT_API_URL = `${API_BASE_URL}/api/chat/respond`;
