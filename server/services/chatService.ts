import { query } from '../db/pool.js';
import { getRedis, KEYS } from '../redis/client.js';
import { generateAiReply } from './aiFallbackService.js';
import { getUserRowById } from './authService.js';
import { getGenderSuffix } from '../utils/ids.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import {
  REPORT_AUTO_FLAG_THRESHOLD,
  REPORT_BAN_DURATION_HOURS,
  restrictUser,
  isUserFlagged as accountIsUserFlagged,
} from './accountService.js';

export interface MessageReplySnippet {
  id: string;
  text: string;
  sender?: 'user' | 'matched';
  senderId?: string | null;
}

export interface MessagePayload {
  id: string;
  sender: 'user' | 'matched' | 'system';
  text: string;
  timestamp: string;
  type?: 'text' | 'image' | 'video' | 'audio' | 'view-once';
  mediaType?: 'image' | 'video' | 'audio';
  replyTo?: MessageReplySnippet;
  /** Own messages: sent | seen (read receipts). */
  status?: 'sent' | 'seen';
  createdAt?: string;
}

function messageTypeFromRow(contentType: string, isViewOnce: boolean): MessagePayload['type'] {
  if (isViewOnce) return 'view-once';
  if (contentType === 'video') return 'video';
  if (contentType === 'audio') return 'audio';
  if (contentType === 'image') return 'image';
  return undefined;
}

function mediaTypeFromRow(contentType: string): MessagePayload['mediaType'] {
  if (contentType === 'video') return 'video';
  if (contentType === 'audio') return 'audio';
  if (contentType === 'image') return 'image';
  return undefined;
}

export async function getChatByRoom(roomId: string) {
  if (useMemoryStore) return memoryStore.getChat(roomId) as Awaited<ReturnType<typeof getChatByRoom>> | null;
  const result = await query<{
    id: string;
    room_id: string;
    user_a_id: string;
    user_b_id: string | null;
    is_locked: boolean;
    mode: string;
    expires_at: string;
    user_a_agreed: boolean;
    user_b_agreed: boolean;
  }>('SELECT * FROM chats WHERE room_id = $1', [roomId]);
  return result.rows[0] || null;
}

export async function saveMessage(
  chatId: string,
  senderId: string,
  body: string,
  contentType = 'text',
  isViewOnce = false,
  replyTo: MessageReplySnippet | null = null,
): Promise<MessagePayload> {
  const replyRecord = replyTo
    ? { id: replyTo.id, text: replyTo.text, senderId: replyTo.senderId ?? null }
    : null;
  if (useMemoryStore) {
    const m = memoryStore.saveMessage(chatId, senderId, body, contentType, isViewOnce, replyRecord);
    return {
      id: m.id, sender: 'user', text: m.body,
      timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      type: messageTypeFromRow(contentType, isViewOnce),
      mediaType: mediaTypeFromRow(contentType),
      replyTo: replyTo ?? undefined,
      status: 'sent',
      createdAt: m.created_at,
    };
  }
  const result = await query<{ id: string; created_at: string }>(
    `INSERT INTO messages (chat_id, sender_id, content_type, body, is_view_once, reply_to)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, created_at`,
    [chatId, senderId, contentType, body, isViewOnce, replyRecord ? JSON.stringify(replyRecord) : null],
  );
  const row = result.rows[0];
  const time = new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return {
    id: row.id,
    sender: 'user',
    text: body,
    timestamp: time,
    type: messageTypeFromRow(contentType, isViewOnce),
    mediaType: mediaTypeFromRow(contentType),
    replyTo: replyTo ?? undefined,
    status: 'sent',
    createdAt: row.created_at,
  };
}

export async function getMessagesForChat(chatId: string, userId: string): Promise<MessagePayload[]> {
  if (useMemoryStore) return memoryStore.getMessages(chatId, userId);
  const chat = await query<{ user_a_id: string; user_b_id: string | null }>(
    'SELECT user_a_id, user_b_id FROM chats WHERE id = $1',
    [chatId],
  );
  const c = chat.rows[0];
  if (!c) return [];

  const result = await query<{
    id: string;
    sender_id: string;
    body: string;
    content_type: string;
    is_view_once: boolean;
    is_deleted: boolean;
    deleted_for: string | null;
    read_at: string | null;
    created_at: string;
    reply_to: { id: string; text: string; senderId: string | null } | null;
    hidden_for_user_ids: string[] | null;
  }>(
    `SELECT * FROM messages
     WHERE chat_id = $1
       AND is_deleted = false
       AND NOT ($2 = ANY(COALESCE(hidden_for_user_ids, '{}')))
     ORDER BY created_at ASC`,
    [chatId, userId],
  );

  return result.rows
    .filter((m) => m.deleted_for !== 'me' || m.sender_id === userId)
    .map((m) => {
      const isSelf = m.sender_id === userId;
      const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return {
        id: m.id,
        sender: isSelf ? 'user' as const : 'matched' as const,
        text: m.is_view_once && m.deleted_for ? 'VIEW ONCE' : m.body,
        timestamp: time,
        type: messageTypeFromRow(m.content_type, m.is_view_once),
        mediaType: mediaTypeFromRow(m.content_type),
        viewOnceState: m.is_view_once && m.deleted_for ? 'viewed' as const : undefined,
        status: isSelf ? (m.read_at ? 'seen' as const : 'sent' as const) : undefined,
        createdAt: m.created_at,
        replyTo: m.reply_to
          ? {
            id: m.reply_to.id,
            text: m.reply_to.text,
            sender: m.reply_to.senderId === userId ? 'user' as const : 'matched' as const,
          }
          : undefined,
      };
    });
}

/** Mark peer-authored messages as read by this reader; returns ids that were updated. */
export async function markMessagesSeenByReader(
  readerId: string,
  messageIds: string[],
): Promise<string[]> {
  const ids = [...new Set(messageIds.filter(Boolean))].slice(0, 200);
  if (!ids.length) return [];

  if (useMemoryStore) {
    return memoryStore.markMessagesSeen(readerId, ids);
  }

  const result = await query<{ id: string }>(
    `UPDATE messages
     SET read_at = COALESCE(read_at, NOW())
     WHERE id = ANY($1::uuid[])
       AND sender_id IS NOT NULL
       AND sender_id != $2
     RETURNING id`,
    [ids, readerId],
  );
  return result.rows.map((r) => r.id);
}

export async function recordDecision(
  roomId: string,
  userId: string,
  decision: 'agree' | 'skip',
): Promise<{ locked: boolean; wiped: boolean }> {
  if (useMemoryStore) return memoryStore.recordDecision(roomId, userId, decision);
  const chat = await getChatByRoom(roomId);
  if (!chat) return { locked: false, wiped: true };

  if (decision === 'skip') {
    await wipeChat(chat.id, roomId);
    return { locked: false, wiped: true };
  }

  const isA = chat.user_a_id === userId;
  const col = isA ? 'user_a_agreed' : 'user_b_agreed';
  await query(`UPDATE chats SET ${col} = true WHERE id = $1`, [chat.id]);

  const updated = await getChatByRoom(roomId);
  if (!updated) return { locked: false, wiped: true };

  const bothAgreed = updated.user_a_agreed && (updated.user_b_agreed || updated.mode === 'ai_test');
  if (bothAgreed) {
    await query('UPDATE chats SET is_locked = true, expires_at = NULL WHERE id = $1', [chat.id]);
    const redis = getRedis();
    const raw = await redis.get(KEYS.room(roomId));
    if (raw) {
      const meta = JSON.parse(raw);
      meta.locked = true;
      await redis.set(KEYS.room(roomId), JSON.stringify(meta), 'EX', 86400);
    }
    return { locked: true, wiped: false };
  }
  return { locked: false, wiped: false };
}

export async function wipeChat(chatId: string, roomId: string): Promise<void> {
  if (useMemoryStore) { memoryStore.wipeChat(roomId); return; }
  await query('DELETE FROM messages WHERE chat_id = $1', [chatId]);
  await query('DELETE FROM chats WHERE id = $1', [chatId]);
  const redis = getRedis();
  await redis.del(KEYS.room(roomId));
}

type MessageAuthRow = {
  id: string;
  chat_id: string;
  sender_id: string | null;
  is_view_once: boolean;
  user_a_id: string;
  user_b_id: string | null;
  room_id: string;
};

export async function getMessageForActor(messageId: string, userId: string): Promise<MessageAuthRow | null> {
  if (useMemoryStore) return memoryStore.getMessageForActor(messageId, userId);
  const result = await query<MessageAuthRow>(
    `SELECT m.id, m.chat_id, m.sender_id, m.is_view_once,
            c.user_a_id, c.user_b_id, c.room_id
     FROM messages m
     JOIN chats c ON c.id = m.chat_id
     WHERE m.id = $1`,
    [messageId],
  );
  const row = result.rows[0];
  if (!row || !isChatParticipant(row, userId)) return null;
  return row;
}

export async function deleteMessage(
  messageId: string,
  userId: string,
  scope: 'me' | 'everyone',
): Promise<boolean> {
  const msg = await getMessageForActor(messageId, userId);
  if (!msg) return false;

  if (useMemoryStore) return memoryStore.deleteMessage(messageId, userId, scope);

  if (scope === 'everyone') {
    if (msg.sender_id !== userId) return false;
    const result = await query(
      `UPDATE messages
       SET is_deleted = true, deleted_for = 'everyone', body = 'This message was deleted'
       WHERE id = $1 AND sender_id = $2`,
      [messageId, userId],
    );
    return (result.rowCount ?? 0) > 0;
  }

  const result = await query(
    `UPDATE messages
     SET hidden_for_user_ids = CASE
       WHEN $2 = ANY(COALESCE(hidden_for_user_ids, '{}')) THEN hidden_for_user_ids
       ELSE array_append(COALESCE(hidden_for_user_ids, '{}'), $2)
     END
     WHERE id = $1`,
    [messageId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function markViewOnceRead(messageId: string, userId: string): Promise<boolean> {
  const msg = await getMessageForActor(messageId, userId);
  if (!msg || !msg.is_view_once) return false;
  if (msg.sender_id === userId) return false;

  if (useMemoryStore) return memoryStore.markViewOnceRead(messageId, userId);

  const result = await query(
    `UPDATE messages
     SET read_at = NOW(), body = 'VIEW ONCE', deleted_for = 'viewed'
     WHERE id = $1 AND is_view_once = true AND sender_id IS DISTINCT FROM $2`,
    [messageId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function generateAiResponse(
  chatId: string,
  roomId: string,
  userId: string,
): Promise<MessagePayload | null> {
  const chat = await getChatByRoom(roomId);
  if (!chat || chat.mode !== 'ai_test') return null;

  if (useMemoryStore) {
    const memChat = memoryStore.getChat(roomId);
    const messages = memoryStore.getMessages(chatId, userId);
    const peerName = memChat?.ai_peer_name || 'Ayesha';
    const interests = memChat?.ai_peer_interests?.length
      ? memChat.ai_peer_interests
      : ['Music', 'Travel'];
    const replyText = await generateAiReply(
      messages.map((m) => ({ sender: m.sender, text: m.text })),
      peerName,
      interests,
      {
        name: peerName,
        gender: memChat?.ai_peer_gender,
        interests,
        style: memChat?.ai_peer_style,
        cityHint: memChat?.ai_peer_city,
      },
    );
    const m = memoryStore.saveMessage(chatId, null, replyText);
    return {
      id: m.id, sender: 'matched', text: replyText,
      timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  }

  const messages = await getMessagesForChat(chatId, userId);
  const user = await getUserRowById(userId);
  const interests = user && Array.isArray(user.interests) ? user.interests : ['Travel', 'Coffee'];

  let peerName = 'Ayesha';
  let peerMeta: {
    name?: string;
    interests?: string[];
    gender?: string;
    style?: string;
    cityHint?: string;
  } = {};
  try {
    const { getRedis } = await import('../redis/client.js');
    const raw = await getRedis().get(`chat:ai-peer:${chatId}`);
    if (raw) {
      peerMeta = JSON.parse(raw) as typeof peerMeta;
      if (peerMeta.name) peerName = peerMeta.name;
      if (peerMeta.interests?.length) {
        /* prefer stored persona interests for replies */
      }
    }
  } catch {
    /* keep default */
  }

  const apiMessages = messages.map((m) => ({
    sender: m.sender === 'user' ? 'user' : 'matched',
    text: m.text,
  }));

  const replyInterests = peerMeta.interests?.length ? peerMeta.interests : interests;
  const replyText = await generateAiReply(apiMessages, peerName, replyInterests, {
    name: peerName,
    gender: peerMeta.gender,
    interests: replyInterests,
    style: peerMeta.style,
    cityHint: peerMeta.cityHint,
  });
  const result = await query<{ id: string; created_at: string }>(
    `INSERT INTO messages (chat_id, sender_id, content_type, body)
     VALUES ($1, NULL, 'text', $2) RETURNING id, created_at`,
    [chatId, replyText],
  );
  const time = new Date(result.rows[0].created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return { id: result.rows[0].id, sender: 'matched', text: replyText, timestamp: time };
}

export async function submitReport(
  reporterId: string,
  reportedUserId: string,
  chatId: string | null,
  reason: string,
): Promise<void> {
  if (useMemoryStore) {
    const wasFlagged = memoryStore.isFlagged(reportedUserId);
    memoryStore.addReport(reporterId, reportedUserId, reason, chatId);
    if (!wasFlagged && memoryStore.isFlagged(reportedUserId)) {
      await restrictUser(reportedUserId, {
        durationHours: REPORT_BAN_DURATION_HOURS,
        source: 'reports',
      });
    }
    return;
  }
  await query(
    `INSERT INTO reports (reporter_id, reported_user_id, chat_id, reason) VALUES ($1, $2, $3, $4)`,
    [reporterId, reportedUserId, chatId, reason],
  );

  const count = await query<{ cnt: string }>(
    `SELECT COUNT(DISTINCT reporter_id) as cnt FROM reports
     WHERE reported_user_id = $1 AND created_at > NOW() - INTERVAL '24 hours'`,
    [reportedUserId],
  );
  if (parseInt(count.rows[0]?.cnt || '0', 10) >= REPORT_AUTO_FLAG_THRESHOLD) {
    const already = await accountIsUserFlagged(reportedUserId);
    if (!already) {
      await restrictUser(reportedUserId, {
        durationHours: REPORT_BAN_DURATION_HOURS,
        source: 'reports',
      });
    }
  }
}

export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.blockUser(blockerId, blockedId);
    return;
  }
  await query(
    `INSERT INTO blocked_users (user_id, blocked_user_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [blockerId, blockedId],
  );
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.unblockUser(blockerId, blockedId);
    return;
  }
  await query(
    'DELETE FROM blocked_users WHERE user_id = $1 AND blocked_user_id = $2',
    [blockerId, blockedId],
  );
}

/** True when blockerId has blocked blockedId (directional). */
export async function hasBlocked(blockerId: string, blockedId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.hasBlocked(blockerId, blockedId);
  const result = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM blocked_users
     WHERE user_id = $1 AND blocked_user_id = $2`,
    [blockerId, blockedId],
  );
  return (result.rows[0]?.n ?? 0) > 0;
}

export async function getBlockedIds(userId: string): Promise<string[]> {
  if (useMemoryStore) return memoryStore.getBlockedIds(userId);
  const result = await query<{ blocked_user_id: string }>(
    'SELECT blocked_user_id FROM blocked_users WHERE user_id = $1',
    [userId],
  );
  return result.rows.map((r) => r.blocked_user_id);
}

/** True when either user has blocked the other. */
export async function isBlockedEitherWay(userA: string, userB: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.isBlockedEitherWay(userA, userB);
  const result = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM blocked_users
     WHERE (user_id = $1 AND blocked_user_id = $2) OR (user_id = $2 AND blocked_user_id = $1)`,
    [userA, userB],
  );
  return (result.rows[0]?.n ?? 0) > 0;
}

export async function isUserFlagged(userId: string): Promise<boolean> {
  return accountIsUserFlagged(userId);
}

export function peerIdFromChat(chat: { user_a_id: string; user_b_id: string | null }, userId: string): string | null {
  if (chat.user_a_id === userId) return chat.user_b_id;
  return chat.user_a_id;
}

export function isChatParticipant(
  chat: { user_a_id: string; user_b_id: string | null },
  userId: string,
): boolean {
  return chat.user_a_id === userId || chat.user_b_id === userId;
}

export async function buildPeerProfile(peerId: string) {
  const row = await getUserRowById(peerId);
  if (!row) return null;
  const gender = row.gender || 'Non-binary';
  const verified = !!(row as { is_verified?: boolean }).is_verified;
  const avatarUri = (row as { avatar_uri?: string | null }).avatar_uri || undefined;
  return {
    id: row.id,
    name: row.display_name,
    age: row.age || 24,
    gender,
    interests: Array.isArray(row.interests) ? row.interests : [],
    displayId: row.user_id,
    isVerified: verified,
    avatarUri,
  };
}
