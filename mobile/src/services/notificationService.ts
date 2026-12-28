import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch, getToken } from './apiClient';

const ENABLED_KEY = '@talkienest_notifications_enabled';

let handlerConfigured = false;
const lastLocalAt = new Map<string, number>();

/** Show notifications while the app is foregrounded (banner + sound). */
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

async function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const channels: Array<{ id: string; name: string }> = [
    { id: 'default', name: 'General' },
    { id: 'messages', name: 'Messages' },
    { id: 'chat_invite', name: 'Chat invites' },
    { id: 'chat_request', name: 'Chat requests' },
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
      sound: 'default',
    });
  }
}

/** Request OS permission. Returns true when granted. */
export async function ensureNotificationPermission(): Promise<boolean> {
  configureNotificationHandler();
  if (!Device.isDevice) {
    // Emulators often can't get Expo push, but local notifications may still work
  }
  const { status: existing } = await Notifications.getPermissionsAsync();
  let status = existing;
  if (existing !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') return false;
  await ensureAndroidChannels();
  return true;
}

async function getExpoPushToken(devicePushToken?: Notifications.DevicePushToken): Promise<string | null> {
  if (!Device.isDevice) return null;

  const allowed = await ensureNotificationPermission();
  if (!allowed) return null;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    (Constants as { easConfig?: { projectId?: string } }).easConfig?.projectId;

  try {
    const result = await Notifications.getExpoPushTokenAsync(
      { projectId, devicePushToken },
    );
    return result.data;
  } catch {
    // No FCM / EAS credentials — local notifications can still work
    return null;
  }
}

/**
 * Register for push and enable local alerts.
 * Returns true when permission is granted (local alerts work even if Expo push fails).
 */
export async function registerForPushNotifications(
  devicePushToken?: Notifications.DevicePushToken,
): Promise<boolean> {
  configureNotificationHandler();
  const allowed = await ensureNotificationPermission();
  if (!allowed) {
    await setEnabledPref(false);
    return false;
  }

  await setEnabledPref(true);

  // Before the login there is no account to attach the token to.
  if (!(await getToken())) return true;
  const token = await getExpoPushToken(devicePushToken);
  if (token) {
    try {
      await apiFetch('/api/auth/push-token', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
    } catch {
      // Prefer stays on — socket-driven local alerts still work
    }
  }
  return true;
}

/** Logout: this phone gets no more pushes. The on/off choice stays for the next login. */
/** After logout the saved login is gone already, so the caller passes it. */
export async function unregisterPushNotifications(token?: string): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // ignore
  }
  try {
    await apiFetch('/api/auth/push-token', {
      method: 'POST',
      body: JSON.stringify({ token: null }),
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    });
  } catch {
    // server unreachable — the next login on any phone replaces the token
  }
}

/** Toggle from Settings. Returns the new effective state. */
export async function setNotificationsEnabled(enabled: boolean): Promise<boolean> {
  if (enabled) {
    return registerForPushNotifications();
  }
  await setEnabledPref(false);
  await unregisterPushNotifications();
  return false;
}

export type PushNotificationPayload = {
  type: 'chat_invite' | 'match_found' | 'gift_received' | 'verification_result' | 'new_message' | string;
  message?: string;
  status?: string;
  fromUserId?: string;
  roomId?: string;
  chatId?: string;
  [key: string]: unknown;
};

function parseNotificationPayload(
  data: Record<string, unknown> | undefined | null,
): PushNotificationPayload | null {
  if (!data || typeof data.type !== 'string' || !data.type) return null;
  return {
    ...data,
    type: data.type,
    message: typeof data.message === 'string' ? data.message : undefined,
    status: typeof data.status === 'string' ? data.status : undefined,
    fromUserId: typeof data.fromUserId === 'string' ? data.fromUserId : undefined,
    roomId: typeof data.roomId === 'string' ? data.roomId : undefined,
    chatId: typeof data.chatId === 'string' ? data.chatId : undefined,
  };
}

/** Immediate local banner (works without Expo push when app/process is alive). */
export async function presentLocalNotification(opts: {
  title: string;
  body: string;
  data: PushNotificationPayload;
  channelId?: string;
  throttleKey?: string;
  throttleMs?: number;
}): Promise<void> {
  if (!(await getNotificationsEnabled())) return;

  const key = opts.throttleKey || opts.data.type || 'default';
  const now = Date.now();
  const gap = opts.throttleMs ?? 2500;
  if (now - (lastLocalAt.get(key) ?? 0) < gap) return;
  lastLocalAt.set(key, now);

  const allowed = await ensureNotificationPermission();
  if (!allowed) return;

  const channelId = opts.channelId
    || (opts.data.type === 'new_message' ? 'messages' : opts.data.type === 'chat_invite' ? 'chat_invite' : 'default');

  await Notifications.scheduleNotificationAsync({
    content: {
      title: opts.title,
      body: opts.body,
      data: opts.data,
      sound: true,
      ...(Platform.OS === 'android' ? { channelId } : {}),
    },
    trigger: null,
  });
}

/** The chat with this person is open now, so its notifications have done their job. */
export async function dismissChatNotifications(friendId: string): Promise<void> {
  const shown = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(shown
    .filter(({ request }) => {
      const data = parseNotificationPayload(request.content.data);
      return data?.type === 'new_message' && data.fromUserId === friendId;
    })
    .map(({ request }) => Notifications.dismissNotificationAsync(request.identifier)));
}

/** Listen for notification taps while the app is running. Returns unsubscribe. */
export function setupNotificationListeners(
  onTap: (data: PushNotificationPayload) => void,
): () => void {
  configureNotificationHandler();
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const raw = response.notification.request.content.data as Record<string, unknown> | undefined;
    const payload = parseNotificationPayload(raw);
    if (payload) onTap(payload);
  });
  return () => sub.remove();
}

/**
 * Re-register Expo push token when the OS rotates the device token.
 * Asking for the token also calls this listener, so the same token must not be asked for again.
 */
export function watchPushTokenRefresh(): () => void {
  let known: unknown;
  const sub = Notifications.addPushTokenListener((deviceToken) => {
    if (deviceToken.data === known) return;
    known = deviceToken.data;
    void getNotificationsEnabled().then((enabled) => {
      if (enabled) void registerForPushNotifications(deviceToken);
    });
  });
  return () => sub.remove();
}

/** Handle a notification that opened the app from a killed / background state. */
export async function consumeInitialNotificationTap(
  onTap: (data: PushNotificationPayload) => void,
): Promise<void> {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (!response) return;

  const raw = response.notification.request.content.data as Record<string, unknown> | undefined;
  const payload = parseNotificationPayload(raw);

  try {
    Notifications.clearLastNotificationResponse();
  } catch {
    // best-effort clear so the same tap is not handled twice
  }

  if (payload) onTap(payload);
}
