import { randomUUID } from 'crypto';
import { query, withTransaction } from '../db/pool.js';
import { getIo } from '../sockets/io.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import * as chatService from './chatService.js';
import * as matchService from './matchService.js';
import { sendPushToUser } from './pushService.js';

const MAX_REQUESTS_PER_DAY = 20;
/** A person who said no is left alone for this long. */
const RETRY_AFTER_DECLINE_DAYS = 30;

type Status = 'pending' | 'accepted' | 'declined';
interface MemRequest { id: string; from: string; to: string; status: Status; createdAt: number; respondedAt: number }
let memoryRequests: MemRequest[] = [];

export function resetChatRequestsForTests(): void {
  memoryRequests = [];
}

const daysAgo = (days: number) => Date.now() - days * 24 * 60 * 60 * 1000;

export class TooManyRequestsError extends Error {}

async function findPending(fromId: string, toId: string): Promise<string | null> {
  if (useMemoryStore) {
    return memoryRequests.find((r) => r.from === fromId && r.to === toId && r.status === 'pending')?.id ?? null;
  }
  const result = await query<{ id: string }>(
    `SELECT id FROM chat_requests WHERE from_user_id = $1 AND to_user_id = $2 AND status = 'pending'`,
    [fromId, toId],
  );
  return result.rows[0]?.id ?? null;
}

/** Returns true when the other person should be told about a new request. */
async function saveRequest(fromId: string, toId: string): Promise<boolean> {
  if (useMemoryStore) {
    if (memoryRequests.filter((r) => r.from === fromId && r.createdAt > daysAgo(1)).length >= MAX_REQUESTS_PER_DAY) {
      throw new TooManyRequestsError('You sent many chat requests today. Try again tomorrow.');
    }
    const old = memoryRequests.find((r) => r.from === fromId && r.to === toId);
    if (old?.status === 'pending') return false;
    if (old?.status === 'declined' && old.respondedAt > daysAgo(RETRY_AFTER_DECLINE_DAYS)) return false;
    memoryRequests = memoryRequests.filter((r) => r !== old);
    memoryRequests.push({
      id: randomUUID(), from: fromId, to: toId, status: 'pending', createdAt: Date.now(), respondedAt: 0,
    });
    return true;
  }
  return withTransaction(async (client) => {
    // Lock the sender so parallel calls cannot pass the daily limit together.
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [fromId]);
    const today = await client.query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM chat_requests
       WHERE from_user_id = $1 AND created_at > NOW() - INTERVAL '1 day'`,
      [fromId],
    );
    if (today.rows[0].n >= MAX_REQUESTS_PER_DAY) {
      throw new TooManyRequestsError('You sent many chat requests today. Try again tomorrow.');
    }
    const saved = await client.query(
      `INSERT INTO chat_requests (from_user_id, to_user_id) VALUES ($1, $2)
       ON CONFLICT (from_user_id, to_user_id) DO UPDATE
       SET status = 'pending', created_at = NOW(), responded_at = NULL
       WHERE chat_requests.status = 'accepted'
          OR (chat_requests.status = 'declined'
              AND chat_requests.responded_at < NOW() - make_interval(days => $3))
       RETURNING id`,
      [fromId, toId, RETRY_AFTER_DECLINE_DAYS],
    );
    return saved.rows.length > 0;
  });
}

export type SendResult =
  | { status: 'sent' }
  | { status: 'open'; roomId: string; chatId: string }
  | null;

/**
 * Asks someone for a chat. It opens at once when both already share a Safe Zone
 * chat or the other person asked first. A refusal is not revealed to the sender.
 */
export async function sendChatRequest(fromId: string, toId: string): Promise<SendResult> {
  const peer = await chatService.buildPeerProfile(toId);
  if (!peer) return null;

  const existing = await matchService.findLockedRoomWithPeer(fromId, toId);
  if (existing) return { status: 'open', ...existing };

  const reverse = await findPending(toId, fromId);
  if (reverse) {
    const opened = await respondToChatRequest(fromId, reverse, true);
    if (opened && 'roomId' in opened) return { status: 'open', roomId: opened.roomId, chatId: opened.chatId };
  }

  if (await saveRequest(fromId, toId)) {
    const from = await chatService.buildPeerProfile(fromId);
    getIo()?.to(matchService.userRoom(toId)).emit('chat_request', { fromUserId: fromId, name: from?.name });
    void sendPushToUser(toId, {
      title: 'New chat request',
      body: `${from?.name ?? 'Someone'} wants to chat with you.`,
      data: { type: 'chat_request' },
    });
  }
  return { status: 'sent' };
}

export async function listChatRequests(userId: string) {
  const rows = useMemoryStore
    ? memoryRequests
      .filter((r) => r.to === userId && r.status === 'pending')
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => ({ id: r.id, from_user_id: r.from, created_at: new Date(r.createdAt) }))
    : (await query<{ id: string; from_user_id: string; created_at: Date }>(
      `SELECT r.id, r.from_user_id, r.created_at FROM chat_requests r
       JOIN users u ON u.id = r.from_user_id AND NOT u.is_flagged
       WHERE r.to_user_id = $1 AND r.status = 'pending'
         AND NOT EXISTS (SELECT 1 FROM blocked_users b
           WHERE (b.user_id = r.to_user_id AND b.blocked_user_id = r.from_user_id)
              OR (b.user_id = r.from_user_id AND b.blocked_user_id = r.to_user_id))
       ORDER BY r.created_at DESC LIMIT 50`,
      [userId],
    )).rows;
  const requests = await Promise.all(rows.map(async (r) => ({
    id: r.id,
    createdAt: r.created_at.toISOString(),
    from: await chatService.buildPeerProfile(r.from_user_id),
  })));
  return requests.filter((r) => r.from);
}

/** Null when there is no such open request to this user. */
export async function respondToChatRequest(
  userId: string,
  requestId: string,
  accept: boolean,
): Promise<{ roomId: string; chatId: string; peerId: string } | { declined: true } | null> {
  const status: Status = accept ? 'accepted' : 'declined';
  let fromId: string | undefined;
  if (useMemoryStore) {
    const request = memoryRequests.find((r) => r.id === requestId && r.to === userId && r.status === 'pending');
    if (request) {
      request.status = status;
      request.respondedAt = Date.now();
      fromId = request.from;
    }
  } else {
    const result = await query<{ from_user_id: string }>(
      `UPDATE chat_requests SET status = $3, responded_at = NOW()
       WHERE id = $1 AND to_user_id = $2 AND status = 'pending' RETURNING from_user_id`,
      [requestId, userId, status],
    );
    fromId = result.rows[0]?.from_user_id;
  }
  if (!fromId) return null;
  if (!accept) return { declined: true };

  const opened = await matchService.openChatWithPeer(userId, fromId);
  if (!opened) return null;
  const me = await chatService.buildPeerProfile(userId);
  getIo()?.to(matchService.userRoom(fromId)).emit('chat_request_accepted', {
    roomId: opened.roomId, chatId: opened.chatId, peerId: userId, name: me?.name,
  });
  void sendPushToUser(fromId, {
    title: 'Chat request accepted',
    body: `${me?.name ?? 'Your friend'} accepted your chat request.`,
    data: { type: 'new_message', fromUserId: userId },
  });
  return { roomId: opened.roomId, chatId: opened.chatId, peerId: fromId };
}
