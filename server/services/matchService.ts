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

  const alreadyWaiting = await redis.get(KEYS.queueWait(userId));
  if (!alreadyWaiting) {
    await redis.set(KEYS.queueWait(userId), Date.now().toString(), 'EX', 120);
    const queueEntry = JSON.stringify({ userId, joinedAt: Date.now() });
    await redis.lpush(KEYS.matchQueue, queueEntry);
  } else {
    await redis.expire(KEYS.queueWait(userId), 120);
  }

  // Try to find a pair
  const entries: string[] = [];
  while (entries.length < 2) {
    const item = await redis.rpop(KEYS.matchQueue);
    if (!item) break;
    const parsed = JSON.parse(item) as { userId: string };
    const duplicate = entries.some((e) => JSON.parse(e).userId === parsed.userId);
    if (duplicate) continue;
    entries.push(item);
  }

  if (entries.length >= 2) {
    const a = JSON.parse(entries[0]) as { userId: string };
    const b = JSON.parse(entries[1]) as { userId: string };

    if (a.userId === b.userId) {
      await redis.lpush(KEYS.matchQueue, entries[0]);
      return null;
    }

    if (await isOnCooldown(a.userId, b.userId) || await isBlockedEitherWay(a.userId, b.userId)) {
      await redis.lpush(KEYS.matchQueue, entries[0], entries[1]);
      return null;
    }

    const userB = await getUserRowById(b.userId);
    const userA = await getUserRowById(a.userId);
    if (!userA || !userB) {
      for (const entry of entries) await redis.lpush(KEYS.matchQueue, entry);
      return null;
    }

    await redis.del(KEYS.queueWait(a.userId));
    await redis.del(KEYS.queueWait(b.userId));

    const { roomId, chatId, expiresAt } = await createChat(a.userId, b.userId, 'p2p');
    const peerForA = toPeerProfile(userB);
    const peerForB = toPeerProfile(userA);

    const resultA = { roomId, chatId, mode: 'p2p' as const, peer: peerForA, expiresAt: expiresAt.toISOString() };
    const resultB = { roomId, chatId, mode: 'p2p' as const, peer: peerForB, expiresAt: expiresAt.toISOString() };
    await redis.set(`match:result:${a.userId}`, JSON.stringify(resultA), 'EX', 120);
    await redis.set(`match:result:${b.userId}`, JSON.stringify(resultB), 'EX', 120);
    // Return result for the caller
    return userId === b.userId ? resultB : resultA;
  }


  // Re-queue unmatched entries
  for (const entry of entries) await redis.lpush(KEYS.matchQueue, entry);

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

const RECENT_PERSONA_LIMIT = 8;

async function recentPersonaIds(userId: string): Promise<string[]> {
  if (useMemoryStore) return memoryStore.getRecentPersonaIds(userId);
  try {
    const redis = getRedis();
    return await redis.lrange(KEYS.recentPersonas(userId), 0, RECENT_PERSONA_LIMIT - 1);
  } catch {
    return [];
  }
}

async function rememberPersona(userId: string, personaId?: string): Promise<void> {
  if (!personaId) return;
  if (useMemoryStore) {
    memoryStore.rememberPersona(userId, personaId);
    return;
  }
  try {
    const redis = getRedis();
    await redis.lpush(KEYS.recentPersonas(userId), personaId);
    await redis.ltrim(KEYS.recentPersonas(userId), 0, RECENT_PERSONA_LIMIT - 1);
    await redis.expire(KEYS.recentPersonas(userId), 60 * 60 * 24 * 30);
  } catch {
    // matching still works without rotation memory
  }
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
  const exclude = await recentPersonaIds(userId);
  const aiPeer = generateAiPeer(interests, user.gender || undefined, exclude);
  aiPeer.displayId = aiPeer.name;
  await rememberPersona(userId, aiPeer.personaId);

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
  const raw = await redis.get(`match:result:${userId}`);
  if (!raw) return null;
  await redis.del(`match:result:${userId}`);
  return JSON.parse(raw) as MatchResult;
}

export async function leaveQueue(userId: string): Promise<void> {
  if (useMemoryStore) { memoryStore.leaveQueue(userId); return; }
  const redis = getRedis();
  await redis.del(KEYS.queueWait(userId));
  // Remove from queue - scan and filter
  const items = await redis.lrange(KEYS.matchQueue, 0, -1);
  await redis.del(KEYS.matchQueue);
  for (const item of items) {
    const parsed = JSON.parse(item) as { userId: string };
    if (parsed.userId !== userId) await redis.lpush(KEYS.matchQueue, item);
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

export type OnlinePreviewUser = {
  id: string;
  userId: string;
  displayName: string;
  gender: string;
  label: 'boy' | 'girl' | 'other';
  age: number;
  online: true;
};

function genderLabel(gender?: string | null): 'boy' | 'girl' | 'other' {
  const g = (gender || '').toLowerCase();
  if (g === 'male') return 'boy';
  if (g === 'female') return 'girl';
  return 'other';
}

/** Top N online users for searching HUD (excludes self + blocked). */
export async function getOnlinePreview(
  viewerId: string,
  limit = 20,
): Promise<OnlinePreviewUser[]> {
  const capped = Math.min(Math.max(limit, 1), 20);
  const onlineIds = await getOnlineUserIds();
  const candidates = onlineIds.filter((id) => id !== viewerId);
  // Shuffle lightly so list feels live
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const out: OnlinePreviewUser[] = [];
  for (const id of candidates) {
    if (out.length >= capped) break;
    if (await isBlockedEitherWay(viewerId, id)) continue;
    const row = await getUserRowById(id);
    if (!row) continue;
    out.push({
      id: row.id,
      userId: row.user_id,
      displayName: row.display_name,
      gender: row.gender || 'Non-binary',
      label: genderLabel(row.gender),
      age: row.age || 18,
      online: true,
    });
  }
  return out;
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

