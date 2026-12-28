import { isUuid } from '../utils/ids.js';
import { readAsDataUri } from './mediaStorage.js';
import { seal } from '../utils/secretBox.js';
import { openText, sealText } from '../utils/messageCipher.js';
import { query } from '../db/pool.js';
import { getRedis, KEYS } from '../redis/client.js';
import { generateAiReply } from './aiFallbackService.js';
import { getUserRowById } from './authService.js';
import { EXTENSION_SECONDS, MAX_EXTENSIONS } from '../constants/chat.js';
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

export type MessageStatus = 'sent' | 'delivered' | 'seen';

export function messageStatus(m: { delivered_at: unknown; read_at: unknown }): MessageStatus {
  if (m.read_at) return 'seen';
  return m.delivered_at ? 'delivered' : 'sent';
}

export interface MessagePayload {
  id: string;
  sender: 'user' | 'matched' | 'system';
  text: string;
  timestamp: string;
  type?: 'text' | 'image' | 'video' | 'audio' | 'view-once';
  mediaType?: 'image' | 'video' | 'audio';
  replyTo?: MessageReplySnippet;
  /** Own messages: stored here, on the other person's phone, or read. */
  status?: MessageStatus;
  createdAt?: string;
  /** Own messages: the id the phone gave it before it was sent. */
  clientTempId?: string;
}


/** Clients can send anything, including ids of messages still being sent. */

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
    extension_count?: number;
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
  clientTempId: string | null = null,
): Promise<MessagePayload> {
  const replyRecord = replyTo
    ? { id: replyTo.id, text: replyTo.text, senderId: replyTo.senderId ?? null }
    : null;
  if (useMemoryStore) {
    const m = memoryStore.saveMessage(chatId, senderId, body, contentType, isViewOnce, replyRecord, clientTempId);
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
  const storedReply = replyRecord && { ...replyRecord, text: sealText(replyRecord.text, chatId) };
  // An address of a photo stays readable: the database frees the file when the message goes.
  const storedBody = contentType === 'text' ? sealText(body, chatId) : body;
  const result = await query<{ id: string; created_at: string }>(
    `INSERT INTO messages (chat_id, sender_id, content_type, body, is_view_once, reply_to, client_temp_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, created_at`,
    [chatId, senderId, contentType, storedBody, isViewOnce, storedReply && JSON.stringify(storedReply), clientTempId],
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

/** A message this phone already sent, also if deleted since, when our answer got lost and it is sent again. */
export async function findSentMessage(
  chatId: string,
  senderId: string,
  clientTempId: string,
): Promise<MessagePayload | null> {
  const messages = await getMessagesForChat(chatId, senderId, clientTempId);
  return messages[0] ?? null;
}

export async function getMessagesForChat(
  chatId: string,
  userId: string,
  onlyClientTempId: string | null = null,
  onlyUnread = false,
): Promise<MessagePayload[]> {
  if (useMemoryStore) {
    return memoryStore.getMessages(chatId, userId)
      .filter((m) => !onlyClientTempId || m.clientTempId === onlyClientTempId);
  }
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
    hidden_for: string[];
    read_at: string | null;
    delivered_at: string | null;
    created_at: string;
    reply_to: { id: string; text: string; senderId: string | null } | null;
    client_temp_id: string | null;
  }>(
    `SELECT * FROM messages
     WHERE chat_id = $1
       AND CASE WHEN $2::text IS NULL THEN is_deleted = false ELSE sender_id = $3 AND client_temp_id = $2 END
       AND (NOT $4 OR (sender_id <> $3 AND read_at IS NULL))
     ORDER BY created_at ASC`,
    [chatId, onlyClientTempId, userId, onlyUnread],
  );

  return result.rows
    .filter((m) => !!onlyClientTempId || !m.hidden_for.includes(userId))
    .filter((m) => m.deleted_for !== 'me' || m.sender_id === userId)
    .map((m) => {
      const isSelf = m.sender_id === userId;
      const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return {
        id: m.id,
        sender: isSelf ? 'user' as const : 'matched' as const,
        text: m.is_view_once && m.deleted_for ? 'VIEW ONCE' : openText(m.body, chatId),
        timestamp: time,
        type: messageTypeFromRow(m.content_type, m.is_view_once),
        mediaType: mediaTypeFromRow(m.content_type),
        viewOnceState: m.is_view_once && m.deleted_for ? 'viewed' as const : undefined,
        status: isSelf ? messageStatus(m) : undefined,
        clientTempId: isSelf ? m.client_temp_id ?? undefined : undefined,
        createdAt: m.created_at,
        replyTo: m.reply_to
          ? {
            id: m.reply_to.id,
            text: openText(m.reply_to.text, chatId),
            sender: m.reply_to.senderId === userId ? 'user' as const : 'matched' as const,
          }
          : undefined,
      };
    });
}

/** Messages this person must not see any more, so their phone can remove its own copy. */
export async function getDeletedMessageIds(chatId: string, userId: string): Promise<string[]> {
  if (useMemoryStore) return memoryStore.getDeletedMessageIds(chatId, userId);
  const result = await query<{ id: string }>(
    `SELECT id FROM messages
     WHERE chat_id = $1
       AND (is_deleted OR $2 = ANY(hidden_for) OR (deleted_for = 'me' AND sender_id IS DISTINCT FROM $2))
     ORDER BY created_at DESC LIMIT 500`,
    [chatId, userId],
  );
  return result.rows.map((r) => r.id);
}

/** Mark peer-authored messages in this chat as read by this reader; returns ids that were updated. */
export async function markMessagesSeenByReader(
  chatId: string,
  readerId: string,
  messageIds: string[],
): Promise<string[]> {
  const ids = [...new Set(messageIds.filter(isUuid))].slice(-500);
  if (!ids.length) return [];

  if (useMemoryStore) {
    return memoryStore.markMessagesSeen(chatId, readerId, ids);
  }

  const result = await query<{ id: string }>(
    `UPDATE messages
     SET read_at = COALESCE(read_at, NOW())
     WHERE id = ANY($1::uuid[])
       AND chat_id = $3
       AND sender_id IS NOT NULL
       AND sender_id != $2
     RETURNING id`,
    [ids, readerId, chatId],
  );
  return result.rows.map((r) => r.id);
}

/** The phone of `receiverId` got these messages. Returns the ones that were still "sent". */
export async function markMessagesDelivered(
  chatId: string,
  receiverId: string,
  messageIds: string[],
): Promise<string[]> {
  const ids = [...new Set(messageIds.filter(isUuid))].slice(0, 200);
  if (!ids.length) return [];
  if (useMemoryStore) return memoryStore.markMessagesDelivered(receiverId, chatId, ids).flatMap((d) => d.messageIds);
  const result = await query<{ id: string }>(
    `UPDATE messages SET delivered_at = NOW()
     WHERE id = ANY($1::uuid[]) AND chat_id = $3 AND sender_id IS NOT NULL AND sender_id <> $2
       AND delivered_at IS NULL AND read_at IS NULL
     RETURNING id`,
    [ids, receiverId, chatId],
  );
  return result.rows.map((r) => r.id);
}

/** The app of `receiverId` is back: everything that waited for it is delivered now. */
export async function markWaitingMessagesDelivered(
  receiverId: string,
): Promise<{ roomId: string; senderId: string; messageIds: string[] }[]> {
  if (useMemoryStore) return memoryStore.markMessagesDelivered(receiverId);
  const result = await query<{ roomId: string; senderId: string; messageIds: string[] }>(
    `WITH done AS (
       UPDATE messages m SET delivered_at = NOW()
       FROM chats c
       WHERE c.id = m.chat_id AND $1 IN (c.user_a_id, c.user_b_id)
         AND m.sender_id IS NOT NULL AND m.sender_id <> $1
         AND m.delivered_at IS NULL AND m.read_at IS NULL
       RETURNING m.id, m.sender_id, c.room_id
     )
     SELECT room_id AS "roomId", sender_id AS "senderId", array_agg(id::text) AS "messageIds"
     FROM done GROUP BY room_id, sender_id`,
    [receiverId],
  );
  return result.rows;
}

/** Agree to keep a chat, or skip it. One UPDATE, so two people agreeing at once always lock it. */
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

  const updated = await query<{ is_locked: boolean }>(
    `UPDATE chats SET
       user_a_agreed = user_a_agreed OR user_a_id = $2,
       user_b_agreed = user_b_agreed OR user_b_id = $2,
       is_locked = is_locked OR (
         (user_a_agreed OR user_a_id = $2)
         AND (mode = 'ai_test' OR user_b_agreed OR user_b_id = $2)
       )
     WHERE id = $1
     RETURNING is_locked`,
    [chat.id, userId],
  );
  if (!updated.rows[0]) return { locked: false, wiped: true };
  if (!updated.rows[0].is_locked) return { locked: false, wiped: false };
  await query('UPDATE chats SET expires_at = NULL WHERE id = $1', [chat.id]);
  return { locked: true, wiped: false };
}

/** Add time to a chat whose timer runs out. Returns the new end time, or null when not allowed. */
export async function extendChat(roomId: string, userId: string): Promise<TimedChatRow | null> {
  if (useMemoryStore) return memoryStore.extendChat(roomId, userId, EXTENSION_SECONDS, MAX_EXTENSIONS);
  // Both people may tap "yes" for the same prompt: the second tap finds plenty of time left.
  const result = await query<TimedChatRow>(
    `UPDATE chats
     SET expires_at = NOW() + $3 * INTERVAL '1 second', extension_count = extension_count + 1
     WHERE room_id = $1 AND $2 IN (user_a_id, user_b_id)
       AND is_locked = false AND extension_count < $4
       AND expires_at < NOW() + INTERVAL '15 seconds'
     RETURNING room_id, is_locked, expires_at, extension_count`,
    [roomId, userId, EXTENSION_SECONDS, MAX_EXTENSIONS],
  );
  return result.rows[0] ?? null;
}

export interface TimedChatRow {
  room_id: string;
  is_locked: boolean;
  expires_at: string;
  extension_count: number;
}

/** Chats that still count down (or ended while no server was running). */
export async function getTimedChats(): Promise<TimedChatRow[]> {
  if (useMemoryStore) return memoryStore.getTimedChats();
  const result = await query<TimedChatRow>(
    `SELECT room_id, is_locked, expires_at, extension_count FROM chats
     WHERE is_locked = false AND expires_at IS NOT NULL`,
  );
  return result.rows;
}

export interface KeptChat {
  roomId: string;
  chatId: string;
  fromUserId: string;
  fromName: string;
  fromGender: string | null;
  fromAge: number | null;
  keptAt: string;
  /** Messages this person has not opened yet, however long the phone was off. */
  unread: number;
  messages: MessagePayload[];
}

const MAX_MISSED_MESSAGES = 50;

/** One chat for each friend, the ones with the newest messages first. */
export async function getKeptChats(userId: string): Promise<KeptChat[]> {
  if (useMemoryStore) return [];
  const result = await query<Omit<KeptChat, 'messages'>>(
    `SELECT * FROM (
       SELECT DISTINCT ON (u.id)
              c.room_id AS "roomId", c.id AS "chatId", u.id AS "fromUserId", u.display_name AS "fromName",
              u.gender AS "fromGender", u.age AS "fromAge",
              COALESCE((SELECT MAX(m.created_at) FROM messages m WHERE m.chat_id = c.id), c.created_at) AS "keptAt",
              (SELECT COUNT(*)::int FROM messages m
               WHERE m.chat_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL
                 AND NOT m.is_deleted AND NOT $1 = ANY(m.hidden_for)) AS unread
       FROM chats c
       JOIN users u ON u.id = CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END
       WHERE $1 IN (c.user_a_id, c.user_b_id) AND c.is_locked = true AND c.mode = 'p2p'
       ORDER BY u.id, c.created_at DESC
     ) kept ORDER BY "keptAt" DESC LIMIT 200`,
    [userId],
  );
  const chats: KeptChat[] = [];
  for (const chat of result.rows) {
    const missed = chat.unread > 0 ? await getMessagesForChat(chat.chatId, userId, null, true) : [];
    chats.push({ ...chat, messages: missed.slice(-MAX_MISSED_MESSAGES) });
  }
  return chats;
}

/** The rooms of a person's kept chats, newest first. */
export async function getKeptRoomIds(userId: string): Promise<string[]> {
  if (useMemoryStore) return [];
  const result = await query<{ room_id: string }>(
    `SELECT room_id FROM chats
     WHERE $1 IN (user_a_id, user_b_id) AND is_locked = true AND mode = 'p2p'
     ORDER BY created_at DESC LIMIT 500`,
    [userId],
  );
  return result.rows.map((r) => r.room_id);
}

/** Delete a chat only if it is still unlocked and its time, plus the grace period, is over. */
export async function wipeExpiredChat(
  roomId: string,
  graceSeconds: number,
): Promise<{ user_a_id: string | null; user_b_id: string | null } | null> {
  if (useMemoryStore) return memoryStore.wipeExpiredChat(roomId, graceSeconds);
  const result = await query<{ user_a_id: string | null; user_b_id: string | null }>(
    `DELETE FROM chats
     WHERE room_id = $1 AND is_locked = false
       AND expires_at <= NOW() - $2 * INTERVAL '1 second'
     RETURNING user_a_id, user_b_id`,
    [roomId, graceSeconds],
  );
  return result.rows[0] ?? null;
}

export async function wipeChat(chatId: string, roomId: string): Promise<void> {
  if (useMemoryStore) { memoryStore.wipeChat(roomId); return; }
  await query('DELETE FROM messages WHERE chat_id = $1', [chatId]);
  await query('DELETE FROM chats WHERE id = $1', [chatId]);
}

/**
 * Delete a message: 'everyone' only by its sender, 'me' by either person in the chat.
 * Returns the room it belongs to, or null when this user may not delete it.
 */
export async function deleteMessage(
  messageId: string,
  userId: string,
  scope: 'me' | 'everyone',
): Promise<string | null> {
  if (!isUuid(messageId)) return null;
  if (useMemoryStore) return memoryStore.deleteMessage(messageId, userId, scope);
  const result = scope === 'everyone'
    ? await query<{ room_id: string }>(
      `UPDATE messages m
       SET is_deleted = true, deleted_for = 'everyone', body = 'This message was deleted'
       FROM chats c
       WHERE m.id = $1 AND c.id = m.chat_id
         AND $2 IN (c.user_a_id, c.user_b_id)
         AND m.sender_id = $2
       RETURNING c.room_id`,
      [messageId, userId],
    )
    : await query<{ room_id: string }>(
      `UPDATE messages m
       SET hidden_for = CASE WHEN $2 = ANY(m.hidden_for) THEN m.hidden_for ELSE array_append(m.hidden_for, $2::uuid) END
       FROM chats c
       WHERE m.id = $1 AND c.id = m.chat_id AND $2 IN (c.user_a_id, c.user_b_id)
       RETURNING c.room_id`,
      [messageId, userId],
    );
  return result.rows[0]?.room_id ?? null;
}

/** Burn a view-once message. Only the person it was sent to can; returns its room, else null. */
export async function markViewOnceRead(messageId: string, userId: string): Promise<string | null> {
  if (!isUuid(messageId)) return null;
  if (useMemoryStore) return memoryStore.markViewOnceRead(messageId, userId);
  const result = await query<{ room_id: string }>(
    `UPDATE messages m
     SET read_at = NOW(), body = 'VIEW ONCE', deleted_for = 'viewed'
     FROM chats c
     WHERE m.id = $1 AND c.id = m.chat_id AND m.is_view_once
       AND $2 IN (c.user_a_id, c.user_b_id)
       AND m.sender_id IS DISTINCT FROM $2
     RETURNING c.room_id`,
    [messageId, userId],
  );
  return result.rows[0]?.room_id ?? null;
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
    [chatId, sealText(replyText, chatId)],
  );
  const time = new Date(result.rows[0].created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return { id: result.rows[0].id, sender: 'matched', text: replyText, timestamp: time };
}

const EVIDENCE_MESSAGES = 30;
const EVIDENCE_PHOTOS = 2;

export interface ReportEvidence {
  sender: 'reporter' | 'reported';
  type: string;
  /** Text, or the photo itself for the newest photos of the reported person. */
  body: string;
  sentAt: string;
}

/** The chat both people were in. The one named in the report wins, if it is really theirs. */
async function findSharedChat(reporterId: string, reportedId: string, chatId: string | null) {
  const result = await query<{ id: string }>(
    `SELECT id FROM chats
     WHERE (user_a_id = $1 AND user_b_id = $2) OR (user_a_id = $2 AND user_b_id = $1)
     ORDER BY (id::text = $3) DESC NULLS LAST, created_at DESC LIMIT 1`,
    [reporterId, reportedId, chatId],
  );
  return result.rows[0]?.id ?? null;
}

/** A timed chat is erased when it ends, so the admin needs a copy of the last messages. */
async function collectEvidence(chatId: string, reportedId: string): Promise<ReportEvidence[]> {
  const { rows } = await query<{ sender_id: string | null; body: string | null; content_type: string; created_at: Date }>(
    `WITH recent AS (
       SELECT *, ROW_NUMBER() OVER (
         PARTITION BY content_type, sender_id ORDER BY created_at DESC
       ) AS nth
       FROM (SELECT * FROM messages WHERE chat_id = $1 AND is_deleted = false
             ORDER BY created_at DESC LIMIT $3) m
     )
     SELECT sender_id, content_type, created_at,
            CASE WHEN content_type = 'text' THEN body
                 WHEN content_type = 'image' AND sender_id = $2 AND nth <= $4 THEN body
            END AS body
     FROM recent ORDER BY created_at`,
    [chatId, reportedId, EVIDENCE_MESSAGES, EVIDENCE_PHOTOS],
  );
  return Promise.all(rows.map(async (m) => ({
    sender: m.sender_id === reportedId ? 'reported' as const : 'reporter' as const,
    type: m.content_type,
    body: (m.content_type === 'image' && m.body ? await readAsDataUri(m.body) : openText(m.body, chatId)) ?? '',
    sentAt: m.created_at.toISOString(),
  })));
}

const SAFETY_REPORTS_PER_HOUR = 5;

/**
 * Filed by the server itself, without a reporter, for messages that it refused.
 * Somebody who keeps sending them cannot fill the moderators' list.
 */
export async function fileSafetyReport(userId: string, text: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.addReport('system', userId, 'child_safety', null);
    return;
  }
  const evidence: ReportEvidence[] = [
    { sender: 'reported', type: 'text', body: text, sentAt: new Date().toISOString() },
  ];
  await query(
    `INSERT INTO reports (reporter_id, reported_user_id, reason, evidence)
     SELECT NULL, $1::uuid, 'child_safety', $2
     WHERE (SELECT COUNT(*) FROM reports
            WHERE reporter_id IS NULL AND reported_user_id = $1::uuid AND reason = 'child_safety'
              AND created_at > NOW() - INTERVAL '1 hour') < $3`,
    [userId, seal(JSON.stringify(evidence), userId), SAFETY_REPORTS_PER_HOUR],
  );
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
      });
    }
    return;
  }
  const sharedChatId = await findSharedChat(reporterId, reportedUserId, chatId);
  const evidence = sharedChatId ? await collectEvidence(sharedChatId, reportedUserId) : null;
  // Pressing Report again and again must not fill the moderators' list with the same report.
  await query(
    `INSERT INTO reports (reporter_id, reported_user_id, chat_id, reason, evidence)
     SELECT $1::uuid, $2::uuid, $3::uuid, $4::text, $5
     WHERE NOT EXISTS (
       SELECT 1 FROM reports
       WHERE reporter_id = $1::uuid AND reported_user_id = $2::uuid AND reason = $4::text
         AND chat_id IS NOT DISTINCT FROM $3::uuid AND resolved_at IS NULL
         AND created_at > NOW() - INTERVAL '1 hour')`,
    [reporterId, reportedUserId, sharedChatId, reason, evidence && seal(JSON.stringify(evidence), reportedUserId)],
  );

  // Only people who really chatted with this person count towards the automatic ban.
  const count = await query<{ cnt: string }>(
    `SELECT COUNT(DISTINCT reporter_id) as cnt FROM reports
     WHERE reported_user_id = $1 AND created_at > NOW() - INTERVAL '24 hours'
       AND evidence IS NOT NULL AND resolution IS DISTINCT FROM 'dismissed'`,
    [reportedUserId],
  );
  if (parseInt(count.rows[0]?.cnt || '0', 10) >= REPORT_AUTO_FLAG_THRESHOLD) {
    const already = await accountIsUserFlagged(reportedUserId);
    if (!already) {
      await restrictUser(reportedUserId, {
        durationHours: REPORT_BAN_DURATION_HOURS,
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
