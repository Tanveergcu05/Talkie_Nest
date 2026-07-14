import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch } from './apiClient';

const ENABLED_KEY = '@talkienest_notifications_enabled';

let handlerConfigured = false;

/** Show notifications while the app is foregrounded (banner, no badge). */
export function configureNotificationHandler(): void {
  if (handlerConfigured) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function getNotificationsEnabled(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(ENABLED_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

async function setEnabledPref(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(ENABLED_KEY, String(enabled));
  } catch {
    // pref is best-effort
  }
}

async function getExpoPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null; // emulators have no push support

  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (existing !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') return null;

  if (Platform.OS === 'android') {
    const channels: Array<{ id: string; name: string }> = [
      { id: 'default', name: 'General' },
      { id: 'chat_invite', name: 'Chat invites' },
      { id: 'match_found', name: 'Match found' },
      { id: 'gift_received', name: 'Gifts' },
      { id: 'verification_result', name: 'Verification' },
    ];
    for (const ch of channels) {
      await Notifications.setNotificationChannelAsync(ch.id, {
        name: ch.name,
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#e11d48',
      });
    }
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants as { easConfig?: { projectId?: string } }).easConfig?.projectId;

  try {
    const result = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    return result.data;
  } catch {
    // No EAS project configured yet (e.g. local dev before `eas init`)
    return null;
  }
}

/**
 * Register for push and send the token to the server.
 * Returns true when push is active.
 */
export async function registerForPushNotifications(): Promise<boolean> {
  configureNotificationHandler();
  const token = await getExpoPushToken();
  if (!token) return false;
  try {
    await apiFetch('/api/auth/push-token', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    await setEnabledPref(true);
    return true;
  } catch {
    return false;
  }
}

/** Remove the token from the server (logout or toggle off). */
export async function unregisterPushNotifications(): Promise<void> {
  await setEnabledPref(false);
  try {
    await apiFetch('/api/auth/push-token', {
      method: 'POST',
      body: JSON.stringify({ token: null }),
    });
  } catch {
    // server unreachable — token stays but user pref is off
  }
}

/** Toggle from Settings. Returns the new effective state. */
export async function setNotificationsEnabled(enabled: boolean): Promise<boolean> {
  if (enabled) {
    return registerForPushNotifications();
  }
  await unregisterPushNotifications();
  return false;
}
