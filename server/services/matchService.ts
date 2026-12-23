import { randomUUID } from 'crypto';
import { query } from '../db/pool.js';
import { getRedis, KEYS } from '../redis/client.js';
import { env } from '../config/env.js';
import { generateAiPeer, generateRoomId } from '../utils/ids.js';
import { getUserRowById } from './authService.js';
import { isBlockedEitherWay } from './chatService.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';

export interface PeerProfile {
  id: string;
  name: string;
  age: number;
  gender: string;
  interests: string[];
  displayId: string;
  isVerified?: boolean;
  avatarUri?: string;
}

export interface MatchResult {
  roomId: string;
  chatId: string;
  mode: 'p2p' | 'ai_test';
  peer: PeerProfile;
  expiresAt: string;
}

async function isOnCooldown(userA: string, userB: string): Promise<boolean> {
  const redis = getRedis();
  const key = KEYS.cooldown(userA, userB);
  const val = await redis.get(key);
  return val !== null && parseInt(val, 10) > 0;
}

export async function addCooldown(userA: string, userB: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.addCooldown(userA, userB);
    return;
  }
  const redis = getRedis();
  const [x, y] = [userA, userB].sort();
  await query(
    `INSERT INTO match_cooldowns (user_a_id, user_b_id, rounds_left)
     VALUES ($1, $2, 3)
     ON CONFLICT (user_a_id, user_b_id) DO UPDATE SET rounds_left = 3`,
    [x, y],
  );
  await redis.set(KEYS.cooldown(userA, userB), '3', 'EX', 3600);
}

export async function clearCooldown(userA: string, userB: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.clearCooldown(userA, userB);
    return;
  }
  const redis = getRedis();
  const [x, y] = [userA, userB].sort();
  await query('DELETE FROM match_cooldowns WHERE user_a_id = $1 AND user_b_id = $2', [x, y]);
  await redis.del(KEYS.cooldown(userA, userB));
}

function toPeerProfile(row: {
  id: string;
  user_id: string;
  display_name: string;
  gender: string | null;
  age: number | null;
  interests: string[];
  is_verified?: boolean;
  avatar_uri?: string | null;
}): PeerProfile {
  const gender = row.gender || 'Non-binary';
  return {
    id: row.id,
    name: row.display_name,
    age: row.age || 24,
    gender,
    interests: Array.isArray(row.interests) ? row.interests : [],
    displayId: row.user_id,
    isVerified: !!row.is_verified,
    avatarUri: row.avatar_uri || undefined,
  };
}

async function createChat(
  userAId: string,
  userBId: string | null,
  mode: 'p2p' | 'ai_test',
): Promise<{ roomId: string; chatId: string; expiresAt: Date }> {
  const roomId = generateRoomId();
  const expiresAt = new Date(Date.now() + env.matchWindowSeconds * 1000);
  const result = await query<{ id: string }>(
    `INSERT INTO chats (room_id, user_a_id, user_b_id, mode, expires_at)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [roomId, userAId, userBId, mode, expiresAt.toISOString()],
  );
  const redis = getRedis();
  await redis.set(
    KEYS.room(roomId),
    JSON.stringify({ chatId: result.rows[0].id, userAId, userBId, mode, expiresAt: expiresAt.toISOString(), locked: false }),
    'EX',
    env.matchWindowSeconds + 120,
  );
  return { roomId, chatId: result.rows[0].id, expiresAt };
}

const MATCH_LOCK_KEY = 'match:lock';
const MATCH_LOCK_MS = 5000;

/**
 * Pair users one request at a time, across every server instance.
 * Returns null when the lock stays busy; the client keeps polling, so it just waits a little longer.
 */
async function withMatchLock<T>(fn: () => Promise<T>): Promise<T | null> {
  const redis = getRedis();
  const token = randomUUID();
  const deadline = Date.now() + 3000;
  while (!(await redis.set(MATCH_LOCK_KEY, token, 'PX', MATCH_LOCK_MS, 'NX'))) {
    if (Date.now() > deadline) return null;
    await new Promise((r) => setTimeout(r, 15 + Math.random() * 25));
  }
  try {
    return await fn();
  } finally {
    // Release only our own lock, never one another request took after ours expired.
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0",
      1, MATCH_LOCK_KEY, token,
    );
  }
}

function queuedUserId(entry: string): string | null {
  try {
    return (JSON.parse(entry) as { userId?: string }).userId ?? null;
  } catch {
    return null;
  }
}

/**
 * Match userId with the longest-waiting compatible user, or leave them in the queue.
 * The caller is always one of the two people in the returned match.
 */
async function pairWithWaitingUser(userId: string): Promise<MatchResult | null> {
  const redis = getRedis();

  // Someone matched us while we waited for the lock.
  const pending = await getMatchResult(userId);
  if (pending) return pending;

  const me = await getUserRowById(userId);
  if (!me) return null;

  const queue = (await redis.lrange(KEYS.matchQueue, 0, -1)).reverse(); // oldest first
  let queued = false;
  for (const entry of queue) {
    const candidateId = queuedUserId(entry);
    if (candidateId === userId) {
      queued = true;
      continue;
    }
    // Drop broken entries and people who stopped searching (their wait key expired).
    if (!candidateId || !(await redis.exists(KEYS.queueWait(candidateId)))) {
      await redis.lrem(KEYS.matchQueue, 0, entry);
      continue;
    }
    if (await isOnCooldown(userId, candidateId) || await isBlockedEitherWay(userId, candidateId)) continue;

    const peer = await getUserRowById(candidateId);
    // Removing the entry claims this person; 0 means they just left the queue.
    if (!(await redis.lrem(KEYS.matchQueue, 0, entry)) || !peer) continue;
    await leaveQueue(candidateId);
    await leaveQueue(userId);

    const { roomId, chatId, expiresAt } = await createChat(candidateId, userId, 'p2p');
    const base = { roomId, chatId, mode: 'p2p' as const, expiresAt: expiresAt.toISOString() };
    const forPeer: MatchResult = { ...base, peer: toPeerProfile(me) };
    await redis.set(`match:result:${candidateId}`, JSON.stringify(forPeer), 'EX', 120);
    return { ...base, peer: toPeerProfile(peer) };
  }

  const waitingSince = await redis.get(KEYS.queueWait(userId));
  await redis.set(KEYS.queueWait(userId), waitingSince ?? Date.now().toString(), 'EX', 120);
  if (!queued) {
    await redis.lpush(KEYS.matchQueue, JSON.stringify({ userId, joinedAt: Date.now() }));
  }
  return null;
}

export async function joinQueue(userId: string, socketId: string): Promise<MatchResult | null> {
  if (useMemoryStore) {
    const result = memoryStore.joinQueue(userId, socketId);
    return result as MatchResult | null;
  }
  const redis = getRedis();
  await redis.del(`user:busy:${userId}`);
  await redis.sadd(KEYS.onlineUsers, userId);
  if (socketId && socketId !== 'http-poll') {
    await redis.set(KEYS.userSocket(userId), socketId, 'EX', 3600);
  }

  const matched = await withMatchLock(() => pairWithWaitingUser(userId));
  if (matched) return matched;

  // Alone past timeout → silent AI partner (prefer real whenever another searcher is waiting)
  if (env.aiFallbackEnabled) {
    const waitRaw = await redis.get(KEYS.queueWait(userId));
    const waitedMs = waitRaw ? Date.now() - parseInt(waitRaw, 10) : 0;
    const queueLen = await redis.llen(KEYS.matchQueue);
    if (waitedMs >= env.matchQueueTimeoutSeconds * 1000 && queueLen <= 1) {
      await leaveQueue(userId);
      return tryAiFallback(userId);
    }
  }

  return null;
}

/** True if another real searcher is waiting (bot must not steal a real match). */
async function hasOtherRealWaiters(userId: string): Promise<boolean> {
  const redis = getRedis();
  const items = await redis.lrange(KEYS.matchQueue, 0, -1);
  for (const item of items) {
    try {
      const parsed = JSON.parse(item) as { userId: string };
      if (parsed.userId && parsed.userId !== userId) return true;
    } catch {
      /* skip bad entries */
    }
  }
  return false;
}

export async function tryAiFallback(userId: string): Promise<MatchResult | null> {
  if (useMemoryStore) return memoryStore.tryAiFallback(userId) as MatchResult | null;
  if (!env.aiFallbackEnabled) return null;

  const user = await getUserRowById(userId);
  if (!user) return null;

  // Only connect a bot when no other real user is in the queue
  if (await hasOtherRealWaiters(userId)) {
    const real = await joinQueue(userId, 'http-poll');
    if (real && real.mode === 'p2p') return real;
    return null;
  }

  await leaveQueue(userId);

  const interests = Array.isArray(user.interests) ? user.interests : [];
  const aiPeer = generateAiPeer(interests, user.gender || undefined);
  aiPeer.displayId = aiPeer.name;

  const { roomId, chatId, expiresAt } = await createChat(userId, null, 'ai_test');
  const result: MatchResult = {
    roomId,
    chatId,
    mode: 'ai_test',
    peer: {
      id: aiPeer.id,
      name: aiPeer.name,
      age: aiPeer.age,
      gender: aiPeer.gender,
      interests: aiPeer.interests,
      displayId: aiPeer.displayId,
    },
    expiresAt: expiresAt.toISOString(),
  };
  const redis = getRedis();
  await redis.set(`match:result:${userId}`, JSON.stringify(result), 'EX', 120);
  await redis.set(
    `chat:ai-peer:${chatId}`,
    JSON.stringify({
      name: aiPeer.name,
      interests: aiPeer.interests,
      gender: aiPeer.gender,
      personaId: aiPeer.personaId,
      style: aiPeer.style,
      cityHint: aiPeer.cityHint,
    }),
    'EX',
    3600,
  );
  return result;
}

export async function getMatchResult(userId: string): Promise<MatchResult | null> {
  if (useMemoryStore) return memoryStore.getMatchResult(userId) as MatchResult | null;
  const redis = getRedis();
  const raw = await redis.eval(
    "local v = redis.call('get', KEYS[1]) redis.call('del', KEYS[1]) return v",
    1, `match:result:${userId}`,
  ) as string | null;
  if (!raw) return null;
  return JSON.parse(raw) as MatchResult;
}

export async function leaveQueue(userId: string): Promise<void> {
  if (useMemoryStore) { memoryStore.leaveQueue(userId); return; }
  const redis = getRedis();
  await redis.del(KEYS.queueWait(userId));
  // Remove only our own entries: rewriting the whole list would lose people joining right now.
  for (const item of await redis.lrange(KEYS.matchQueue, 0, -1)) {
    if (queuedUserId(item) === userId) await redis.lrem(KEYS.matchQueue, 0, item);
  }
}

export async function getOnlineCount(): Promise<number> {
  if (useMemoryStore) return memoryStore.getOnlineCount();
  const redis = getRedis();
  return redis.scard(KEYS.onlineUsers);
}

export async function getOnlineUserIds(): Promise<string[]> {
  if (useMemoryStore) return memoryStore.getOnlineUserIds();
  const redis = getRedis();
  return redis.smembers(KEYS.onlineUsers);
}

export async function getFreeUserIds(): Promise<string[]> {
  if (useMemoryStore) return memoryStore.getFreeUserIds();
  const redis = getRedis();
  const online = await redis.smembers(KEYS.onlineUsers);
  const free: string[] = [];
  for (const id of online) {
    const busy = await redis.get(`user:busy:${id}`);
    if (!busy) free.push(id);
  }
  return free;
}

export async function setUserOnline(userId: string, socketId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.setOnline(userId, socketId);
    return;
  }
  const redis = getRedis();
  await redis.sadd(KEYS.onlineUsers, userId);
  if (socketId && socketId !== 'http-poll') {
    await redis.set(KEYS.userSocket(userId), socketId, 'EX', 3600);
  }
}

export async function setUserBusy(userId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.setBusy(userId);
    return;
  }
  const redis = getRedis();
  await redis.set(`user:busy:${userId}`, '1', 'EX', 600);
  await leaveQueue(userId);
}

export async function setUserFree(userId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.setFree(userId);
    return;
  }
  const redis = getRedis();
  await redis.del(`user:busy:${userId}`);
  await redis.sadd(KEYS.onlineUsers, userId);
}

export async function isUserBusy(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.isBusy(userId);
  const redis = getRedis();
  return (await redis.get(`user:busy:${userId}`)) !== null;
}

export async function setUserOffline(userId: string): Promise<void> {
  if (useMemoryStore) { memoryStore.setOffline(userId); return; }
  const redis = getRedis();
  await redis.srem(KEYS.onlineUsers, userId);
  await redis.del(KEYS.userSocket(userId));
  await redis.del(`user:busy:${userId}`);
  await leaveQueue(userId);
}

export async function getSocketId(userId: string): Promise<string | null> {
  if (useMemoryStore) return memoryStore.getSocketId(userId);
  const redis = getRedis();
  return redis.get(KEYS.userSocket(userId));
}

export async function isUserOnline(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.isUserOnline(userId);
  const redis = getRedis();
  return (await redis.sismember(KEYS.onlineUsers, userId)) === 1;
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
  // Pipelined SISMEMBER works on every Redis version (SMISMEMBER needs 6.2+).
  const pipe = getRedis().pipeline();
  for (const id of userIds) pipe.sismember(KEYS.onlineUsers, id);
  const results = (await pipe.exec()) ?? [];
  userIds.forEach((id, i) => {
    const entry = results[i];
    if (!entry || entry[0]) throw entry?.[0] ?? new Error('Presence lookup failed');
    out[id] = entry[1] === 1;
  });
  return out;
}

export async function findLockedRoomWithPeer(
  userId: string,
  peerId: string,
): Promise<{ roomId: string; chatId: string } | null> {
  if (useMemoryStore) return memoryStore.findLockedChatWithPeer(userId, peerId);
  const result = await query<{ room_id: string; id: string }>(
    `SELECT room_id, id FROM chats
     WHERE is_locked = true AND mode = 'p2p'
       AND ((user_a_id = $1 AND user_b_id = $2) OR (user_a_id = $2 AND user_b_id = $1))
     ORDER BY created_at DESC LIMIT 1`,
    [userId, peerId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { roomId: row.room_id, chatId: row.id };
}

async function createLockedChat(
  userAId: string,
  userBId: string,
): Promise<{ roomId: string; chatId: string }> {
  const roomId = generateRoomId();
  const result = await query<{ id: string }>(
    `INSERT INTO chats (room_id, user_a_id, user_b_id, mode, is_locked, expires_at, user_a_agreed, user_b_agreed)
     VALUES ($1, $2, $3, 'p2p', true, NULL, true, true) RETURNING id`,
    [roomId, userAId, userBId],
  );
  const redis = getRedis();
  await redis.set(
    KEYS.room(roomId),
    JSON.stringify({ chatId: result.rows[0].id, userAId, userBId, mode: 'p2p', locked: true }),
    'EX',
    86400 * 7,
  );
  return { roomId, chatId: result.rows[0].id };
}

/** Resume an existing locked room or open a new persistent room with a previous friend. */
export async function openChatWithPeer(
  userId: string,
  peerId: string,
): Promise<{ roomId: string; chatId: string; created: boolean } | null> {
  if (await isBlockedEitherWay(userId, peerId)) return null;
  if (useMemoryStore) return memoryStore.openChatWithPeer(userId, peerId);
  const peer = await getUserRowById(peerId);
  if (!peer) return null;

  const existing = await findLockedRoomWithPeer(userId, peerId);
  if (existing) return { ...existing, created: false };

  await clearCooldown(userId, peerId);
  const opened = await createLockedChat(userId, peerId);
  return { ...opened, created: true };
}

export async function peekMatchResult(userId: string): Promise<MatchResult | null> {
  if (useMemoryStore) return memoryStore.peekMatchResult(userId) as MatchResult | null;
  const redis = getRedis();
  const raw = await redis.get(`match:result:${userId}`);
  if (!raw) return null;
  return JSON.parse(raw) as MatchResult;
}

