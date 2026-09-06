import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import { outboundFetch } from '../utils/outboundFetch.js';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** Throttle: don't push the same user more than once per window */
const lastPushAt = new Map<string, number>();
const PUSH_THROTTLE_MS = 30 * 60 * 1000; // 30 minutes for invite-style pushes

export interface PushMessage {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

function isExpoPushToken(token: string): boolean {
  return /^(ExponentPushToken|ExpoPushToken)\[.+\]$/.test(token);
}

export async function savePushToken(userId: string, token: string | null): Promise<void> {
  if (token && !isExpoPushToken(token)) {
    throw new Error('Invalid push token format');
  }
  if (useMemoryStore) {
    memoryStore.setPushToken(userId, token);
    return;
  }
  await query(
    `UPDATE users SET push_token = $1, push_enabled = $2 WHERE id = $3`,
    [token, token !== null, userId],
  );
}

export async function getPushToken(userId: string): Promise<string | null> {
  if (useMemoryStore) {
    return memoryStore.getPushToken(userId);
  }
  const result = await query<{ push_token: string | null; push_enabled: boolean }>(
    `SELECT push_token, push_enabled FROM users WHERE id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row || !row.push_enabled) return null;
  return row.push_token;
}

/** Users with a push token, excluding the given ids. DB mode caps at 100. */
export async function getPushableUserIds(excludeIds: string[] = []): Promise<string[]> {
  if (useMemoryStore) {
    return memoryStore.listPushableUserIds().filter((id) => !excludeIds.includes(id));
  }
  const result = await query<{ id: string }>(
    `SELECT id FROM users
     WHERE push_token IS NOT NULL AND push_enabled = TRUE
     LIMIT 100`,
  );
  return result.rows.map((r) => r.id).filter((id) => !excludeIds.includes(id));
}

async function sendExpoPush(
  token: string,
  message: PushMessage,
  options?: { userId?: string },
): Promise<boolean> {
  try {
    const res = await outboundFetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        to: token,
        title: message.title,
        body: message.body,
        data: message.data ?? {},
        sound: 'default',
        priority: 'high',
        channelId:
          typeof message.data?.type === 'string' && message.data.type === 'new_message'
            ? 'messages'
            : typeof message.data?.type === 'string'
              ? message.data.type
              : 'default',
      }),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as {
      data?: { status?: string; message?: string; details?: { error?: string } };
    };
    if (json.data?.status === 'error') {
      if (options?.userId && json.data.details?.error === 'DeviceNotRegistered') {
        await savePushToken(options.userId, null);
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Send a push to one user (no throttle — caller decides). */
export async function sendPushToUser(userId: string, message: PushMessage): Promise<boolean> {
  const token = await getPushToken(userId);
  if (!token) return false;
  return sendExpoPush(token, message, { userId });
}

/** Invite-style push with per-user throttle so users are not spammed. */
export async function sendThrottledPush(userId: string, message: PushMessage): Promise<boolean> {
  const now = Date.now();
  const last = lastPushAt.get(userId) ?? 0;
  if (now - last < PUSH_THROTTLE_MS) return false;
  const sent = await sendPushToUser(userId, message);
  if (sent) lastPushAt.set(userId, now);
  return sent;
}
