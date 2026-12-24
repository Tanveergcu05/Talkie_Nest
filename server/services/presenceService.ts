import { getRedis, KEYS } from '../redis/client.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';

/**
 * Who is online.
 *
 * Every live connection is an entry that expires on its own unless the server holding it keeps
 * refreshing it. So one closed connection never marks a user offline while another is open, and
 * a crashed server never leaves "ghost" users behind.
 */
export const PRESENCE_TTL_MS = 60_000;
export const PRESENCE_REFRESH_MS = 20_000;
/** After the last connection closes, the user is not matched with new people for this long, unless they come back. */
const AWAY_SECONDS = 15;

/** Socket.IO room holding every connection of one user. */
export const userRoom = (userId: string) => `user:${userId}`;

export interface Connection { userId: string; socketId: string }

export async function refreshConnections(connections: Connection[]): Promise<void> {
  if (useMemoryStore || !connections.length) return;
  const expiresAt = Date.now() + PRESENCE_TTL_MS;
  const pipe = getRedis().pipeline();
  for (const { userId, socketId } of connections) {
    pipe.zadd(KEYS.presence, expiresAt, userId);
    pipe.zadd(KEYS.connections(userId), expiresAt, socketId);
    pipe.pexpire(KEYS.connections(userId), PRESENCE_TTL_MS * 2);
    pipe.del(KEYS.away(userId));
  }
  pipe.zremrangebyscore(KEYS.presence, 0, Date.now());
  await pipe.exec();
}

/** Mark online. Without a socket (HTTP polling) the user stays online for one TTL. */
export async function setUserOnline(userId: string, socketId?: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.setOnline(userId, socketId);
    return;
  }
  if (socketId) {
    await refreshConnections([{ userId, socketId }]);
    return;
  }
  await getRedis().zadd(KEYS.presence, Date.now() + PRESENCE_TTL_MS, userId);
}

/** Forget one closed connection. Returns true while the user has another one open. */
export async function removeConnection(userId: string, socketId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.removeConnection(userId, socketId);
  await getRedis().zrem(KEYS.connections(userId), socketId);
  if (await isUserConnected(userId)) return true;
  await getRedis().set(KEYS.away(userId), '1', 'EX', AWAY_SECONDS);
  return false;
}

/** True when a live socket exists, so events reach the user without a push notification. */
export async function isUserConnected(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.isUserConnected(userId);
  return (await getRedis().zcount(KEYS.connections(userId), Date.now(), '+inf')) > 0;
}

/** Forget the user completely (all connections closed, or the account was restricted/deleted). */
export async function clearPresence(userId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.setOffline(userId);
    return;
  }
  await getRedis().pipeline()
    .zrem(KEYS.presence, userId)
    .del(KEYS.connections(userId), KEYS.busy(userId))
    .exec();
}

export async function getOnlineCount(): Promise<number> {
  if (useMemoryStore) return memoryStore.getOnlineCount();
  return getRedis().zcount(KEYS.presence, Date.now(), '+inf');
}

export async function getOnlineUserIds(): Promise<string[]> {
  if (useMemoryStore) return memoryStore.getOnlineUserIds();
  return getRedis().zrangebyscore(KEYS.presence, Date.now(), '+inf');
}

export async function getFreeUserIds(): Promise<string[]> {
  if (useMemoryStore) return memoryStore.getFreeUserIds();
  const online = await getOnlineUserIds();
  if (!online.length) return [];
  const busy = await getRedis().mget(online.map(KEYS.busy));
  return online.filter((_, i) => !busy[i]);
}

/** Free to be invited again. Does not make an offline user look online. */
export async function setUserFree(userId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.setFree(userId);
    return;
  }
  await getRedis().del(KEYS.busy(userId));
}

export async function isUserBusy(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.isBusy(userId);
  return (await getRedis().get(KEYS.busy(userId))) !== null;
}

export async function isUserOnline(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.isUserOnline(userId);
  return Number(await getRedis().zscore(KEYS.presence, userId)) > Date.now();
}

/** Max ids accepted by the batch presence endpoint in one request. */
export const PRESENCE_BATCH_MAX = 100;
const PRESENCE_ID_MAX_LEN = 64;

/**
 * Validate + dedupe ids for batch presence. Returns null when the body is not
 * an array or has more than PRESENCE_BATCH_MAX ids; drops blank / non-string /
 * oversized entries so one bad id never fails the whole request.
 */
export function normalizePresenceIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  if (raw.length > PRESENCE_BATCH_MAX) return null;
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const id = v.trim();
    if (!id || id.length > PRESENCE_ID_MAX_LEN) continue;
    seen.add(id);
  }
  return [...seen];
}

/** Online map for many users in one round trip (one Redis pipeline). */
export async function getOnlineMap(userIds: string[]): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  if (userIds.length === 0) return out;
  if (useMemoryStore) {
    for (const id of userIds) out[id] = memoryStore.isUserOnline(id);
    return out;
  }
  const now = Date.now();
  // Pipelined ZSCORE works on every Redis version (ZMSCORE needs 6.2+).
  const pipe = getRedis().pipeline();
  for (const id of userIds) pipe.zscore(KEYS.presence, id);
  const results = (await pipe.exec()) ?? [];
  userIds.forEach((id, i) => {
    const entry = results[i];
    if (!entry || entry[0]) throw entry?.[0] ?? new Error('Presence lookup failed');
    out[id] = Number(entry[1]) > now;
  });
  return out;
}
