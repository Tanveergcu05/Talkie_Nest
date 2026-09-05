import { Server } from 'socket.io';
import { verifyToken } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';
import { ACCOUNT_RESTRICTED_MESSAGE, isUserFlagged } from '../services/accountService.js';
import * as matchService from '../services/matchService.js';
import * as chatService from '../services/chatService.js';
import * as coinService from '../services/coinService.js';
import * as pushService from '../services/pushService.js';
import { getUserRowById } from '../services/authService.js';
import { getRedis, KEYS } from '../redis/client.js';
import { useMemoryStore } from '../store/memory.js';
import {
  AuthedSocket,
  logSocketAuthFailure,
  logSocketError,
  safeSocketHandler,
  socketLog,
} from './socketLogger.js';

const roomTimers = new Map<string, ReturnType<typeof setInterval>>();
const roomDeadlineMs = new Map<string, number>();
const roomGraceUntilMs = new Map<string, number>();
const roomExtensionCount = new Map<string, number>();
const lastInviteAt = new Map<string, number>();
const TIMER_GRACE_MS = 20_000;
const EXTENSION_SECONDS = 300;
const MAX_EXTENSIONS = 2;

function inboxPreview(text: string, type?: string, mediaType?: string): string {
  if (type === 'image' || mediaType === 'image') return '📷 Photo';
  if (type === 'video' || mediaType === 'video') return '🎬 Video';
  if (type === 'audio' || mediaType === 'audio') return '🎤 Voice message';
  if (type === 'view-once') return '👁️ View once';
  if (text?.startsWith('[GIFT]')) return text.replace('[GIFT]', '🎁').trim();
  return (text || 'New message').slice(0, 80);
}

const BLOCKED_MESSAGE_ERROR = 'You cannot message this user';

async function rejectIfRestricted(socket: AuthedSocket, userId: string): Promise<boolean> {
  if (await isUserFlagged(userId)) {
    socket.emit('account_restricted', { message: ACCOUNT_RESTRICTED_MESSAGE });
    socket.disconnect(true);
    return true;
  }
  return false;
}

async function canSendInvite(userId: string): Promise<boolean> {
  if (useMemoryStore) {
    const last = lastInviteAt.get(userId) ?? 0;
    if (Date.now() - last < 8000) return false;
    lastInviteAt.set(userId, Date.now());
    return true;
  }
  const ok = await getRedis().set(KEYS.inviteAt(userId), '1', 'EX', 8, 'NX');
  return ok === 'OK';
}

async function rejectIfMessagingBlocked(
  socket: AuthedSocket,
  userId: string,
  chat: { user_a_id: string; user_b_id: string | null },
  clientTempId?: string,
): Promise<boolean> {
  const peerId = chatService.peerIdFromChat(chat, userId);
  if (!peerId) return false;
  if (await chatService.isBlockedEitherWay(userId, peerId)) {
    socket.emit('error_message', {
      error: BLOCKED_MESSAGE_ERROR,
      ...(clientTempId ? { clientTempId } : {}),
    });
    return true;
  }
  return false;
}

/** Deliver to peer's personal socket so unread badges work even if they aren't in the room.
 *  Also sends a push when the peer is offline or not currently inside this chat room.
 */
async function notifyPeerInbox(
  io: Server,
  chat: { id: string; user_a_id: string; user_b_id: string | null },
  senderId: string,
  roomId: string,
  message: Record<string, unknown>,
): Promise<void> {
  const peerId = chatService.peerIdFromChat(chat, senderId);
  if (!peerId) return;
  if (await chatService.isBlockedEitherWay(senderId, peerId)) return;

  const sender = await getUserRowById(senderId);
  const text = typeof message.text === 'string' ? message.text : '';
  const type = typeof message.type === 'string' ? message.type : undefined;
  const mediaType = typeof message.mediaType === 'string' ? message.mediaType : undefined;
  const preview = inboxPreview(text, type, mediaType);
  const fromName = sender?.display_name || 'Someone';

  const peerSid = await matchService.getSocketId(peerId);

  if (peerSid && peerSid !== 'http-poll') {
    io.to(peerSid).emit('inbox_message', {
      roomId,
      chatId: chat.id,
      fromUserId: senderId,
      fromName,
      fromGender: sender?.gender || undefined,
      fromAge: sender?.age || undefined,
      preview,
      message: { ...message, sender: 'matched', roomId },
    });
  }

  // Offline peer → Expo push (online peers get local alert via inbox_message on device)
  if (!peerSid || peerSid === 'http-poll') {
    void pushService.sendPushToUser(peerId, {
      title: fromName,
      body: preview || 'New message',
      data: {
        type: 'new_message',
        fromUserId: senderId,
        roomId,
        chatId: chat.id,
        message: preview,
      },
    }).catch((err) => {
      logger.warn({ err, peerId }, 'Message push failed');
    });
  }
}

function stopRoomInterval(roomId: string) {
  const t = roomTimers.get(roomId);
  if (t) clearInterval(t);
  roomTimers.delete(roomId);
}

function clearRoomTimer(roomId: string) {
  stopRoomInterval(roomId);
  roomDeadlineMs.delete(roomId);
  roomGraceUntilMs.delete(roomId);
  roomExtensionCount.delete(roomId);
  if (!useMemoryStore) {
    const redis = getRedis();
    void redis.del(KEYS.roomDeadline(roomId), KEYS.roomGrace(roomId), KEYS.roomExt(roomId), KEYS.roomWiped(roomId));
  }
}

async function setRoomDeadline(roomId: string, deadlineMs: number): Promise<void> {
  roomDeadlineMs.set(roomId, deadlineMs);
  if (useMemoryStore) return;
  const ttl = Math.max(60, Math.ceil((deadlineMs - Date.now()) / 1000) + 120);
  await getRedis().set(KEYS.roomDeadline(roomId), String(deadlineMs), 'EX', ttl);
}

async function getRoomDeadline(roomId: string): Promise<number | null> {
  if (!useMemoryStore) {
    const raw = await getRedis().get(KEYS.roomDeadline(roomId));
    if (raw) return Number(raw);
  }
  return roomDeadlineMs.get(roomId) ?? null;
}

async function getSecondsLeft(roomId: string): Promise<number> {
  const deadline = await getRoomDeadline(roomId);
  if (!deadline) return env.matchWindowSeconds;
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

async function getExtensionCount(roomId: string): Promise<number> {
  if (!useMemoryStore) {
    const raw = await getRedis().get(KEYS.roomExt(roomId));
    if (raw) return Number(raw) || 0;
  }
  return roomExtensionCount.get(roomId) ?? 0;
}

async function setExtensionCount(roomId: string, count: number): Promise<void> {
  roomExtensionCount.set(roomId, count);
  if (!useMemoryStore) {
    await getRedis().set(KEYS.roomExt(roomId), String(count), 'EX', 86400);
  }
}

async function tryClaimWipe(roomId: string): Promise<boolean> {
  if (useMemoryStore) {
    if (roomGraceUntilMs.has(`wiped:${roomId}`)) return false;
    roomGraceUntilMs.set(`wiped:${roomId}`, 1);
    return true;
  }
  const ok = await getRedis().set(KEYS.roomWiped(roomId), '1', 'EX', 120, 'NX');
  return ok === 'OK';
}

async function extendRoomTimer(roomId: string, extraSeconds: number): Promise<{ ok: boolean; secondsLeft: number; error?: string }> {
  const count = await getExtensionCount(roomId);
  if (count >= MAX_EXTENSIONS) {
    return { ok: false, secondsLeft: await getSecondsLeft(roomId), error: 'No more extensions left' };
  }
  const now = Date.now();
  const current = await getRoomDeadline(roomId);
  const base = current && current > now ? current : now;
  await setRoomDeadline(roomId, base + extraSeconds * 1000);
  await setExtensionCount(roomId, count + 1);
  roomGraceUntilMs.delete(roomId);
  if (!useMemoryStore) await getRedis().del(KEYS.roomGrace(roomId));
  return { ok: true, secondsLeft: await getSecondsLeft(roomId) };
}

function startRoomTimer(io: Server, roomId: string) {
  stopRoomInterval(roomId);
  void setRoomDeadline(roomId, Date.now() + env.matchWindowSeconds * 1000);

  const interval = setInterval(async () => {
    const seconds = await getSecondsLeft(roomId);
    io.to(roomId).emit('timer_tick', { secondsLeft: seconds });

    if (seconds > 0) return;

    let graceUntil = roomGraceUntilMs.get(roomId) ?? 0;
    if (!useMemoryStore) {
      const raw = await getRedis().get(KEYS.roomGrace(roomId));
      if (raw) graceUntil = Number(raw);
    }
    if (!graceUntil) {
      graceUntil = Date.now() + TIMER_GRACE_MS;
      roomGraceUntilMs.set(roomId, graceUntil);
      if (!useMemoryStore) {
        await getRedis().set(KEYS.roomGrace(roomId), String(graceUntil), 'PX', TIMER_GRACE_MS + 1000);
      }
      io.to(roomId).emit('timer_expired', { graceSeconds: Math.ceil(TIMER_GRACE_MS / 1000) });
      return;
    }
    if (Date.now() < graceUntil) return;

    clearRoomTimer(roomId);
    if (!(await tryClaimWipe(roomId))) return;
    const chat = await chatService.getChatByRoom(roomId);
    if (chat && !chat.is_locked) {
      await chatService.wipeChat(chat.id, roomId);
      io.to(roomId).emit('session_wiped', { reason: 'timeout' });
      if (chat.user_a_id) await freeUser(io, chat.user_a_id);
      if (chat.user_b_id) await freeUser(io, chat.user_b_id);
    }
  }, 1000);

  roomTimers.set(roomId, interval);
}

async function broadcastPresence(io: Server) {
  const onlineCount = await matchService.getOnlineCount();
  const freeIds = await matchService.getFreeUserIds();
  io.emit('presence_update', {
    onlineCount,
    freeCount: freeIds.length,
  });
}

/** Notify free users (not in chat) that someone is available / inviting */
async function sendChatInvites(io: Server, exceptUserId?: string) {
  const freeIds = await matchService.getFreeUserIds();
  if (freeIds.length < 2) return;

  for (const id of freeIds) {
    if (exceptUserId && id === exceptUserId) continue;
    if (!(await canSendInvite(id))) continue;

    const sid = await matchService.getSocketId(id);
    if (!sid || sid === 'http-poll') continue;

    io.to(sid).emit('chat_invite', {
      message: 'A user is online and wants to chat',
      freeCount: freeIds.length,
    });
  }

  // Offline users with push tokens get a (heavily throttled) push notification
  notifyOfflineUsersViaPush(freeIds).catch((err) => {
    logger.warn({ err }, 'Push invite notification failed');
  });
}

/** Push "people are online" to users who are not connected right now. */
async function notifyOfflineUsersViaPush(onlineFreeIds: string[]) {
  const candidates = await pushService.getPushableUserIds(onlineFreeIds);
  for (const userId of candidates) {
    if (await matchService.isUserOnline(userId)) continue;
    await pushService.sendThrottledPush(userId, {
      title: 'TalkieNest',
      body: 'People are online and ready to chat. Jump back in!',
      data: {
        type: 'chat_invite',
        message: 'People are online and ready to chat. Jump back in!',
      },
    });
  }
}

async function freeUser(io: Server, userId: string) {
  await matchService.setUserFree(userId);
  const sid = await matchService.getSocketId(userId);
  if (sid && sid !== 'http-poll') {
    const freeIds = await matchService.getFreeUserIds();
    const others = freeIds.filter((id) => id !== userId);
    if (others.length > 0) {
      io.to(sid).emit('chat_invite', {
        message: 'Someone is inviting you to chat',
        freeCount: freeIds.length,
      });
      lastInviteAt.set(userId, Date.now());
      if (!useMemoryStore) {
        void getRedis().set(KEYS.inviteAt(userId), '1', 'EX', 8);
      }
    }
  }
  await broadcastPresence(io);
}

function trackJoinedRoom(socket: AuthedSocket, roomId: string) {
  if (!socket.roomIds) socket.roomIds = new Set();
  socket.roomIds.add(roomId);
  socket.roomId = roomId;
  socket.join(roomId);
}

async function deliverMatch(
  io: Server,
  callerSocket: AuthedSocket,
  callerId: string,
  callerResult: matchService.MatchResult,
) {
  // Leave match queue only — stay free so users can keep prior chats and match again.
  await matchService.leaveQueue(callerId);

  // Silent AI partner — only notify the human caller
  if (callerResult.mode === 'ai_test') {
    callerSocket.emit('match_found', callerResult);
    trackJoinedRoom(callerSocket, callerResult.roomId);
    startRoomTimer(io, callerResult.roomId);
    await matchService.setUserFree(callerId);
    await broadcastPresence(io);
    return;
  }

  const peerId = callerResult.peer.id;
  await matchService.leaveQueue(peerId);

  callerSocket.emit('match_found', callerResult);
  trackJoinedRoom(callerSocket, callerResult.roomId);

  let peerResult = await matchService.getMatchResult(peerId);
  if (!peerResult) {
    const peerProfile = await chatService.buildPeerProfile(callerId);
    if (peerProfile) {
      peerResult = { ...callerResult, peer: peerProfile };
    }
  }
  if (!peerResult) {
    await matchService.setUserFree(callerId);
    return;
  }

  const peerSocketId = await matchService.getSocketId(peerId);
  if (peerSocketId && peerSocketId !== 'http-poll') {
    io.to(peerSocketId).emit('match_found', peerResult);
    const peerSocket = io.sockets.sockets.get(peerSocketId) as AuthedSocket | undefined;
    if (peerSocket) {
      trackJoinedRoom(peerSocket, callerResult.roomId);
    }
  }

  startRoomTimer(io, callerResult.roomId);
  // Multi-chat: matched users stay free for more Nest matches / friend chats
  await matchService.setUserFree(callerId);
  await matchService.setUserFree(peerId);
  await broadcastPresence(io);
}

export function setupSockets(io: Server): void {
  io.engine.on('connection_error', (err) => {
    logger.error({
      err: { message: err.message, code: err.code, context: err.context },
    }, 'Socket connection error');
  });

  io.use(async (socket: AuthedSocket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.toString().replace('Bearer ', '');
    if (!token) {
      logSocketAuthFailure(socket, 'missing_token');
      return next(new Error('Unauthorized'));
    }
    const user = verifyToken(token);
    if (!user) {
      logSocketAuthFailure(socket, 'invalid_token');
      return next(new Error('Invalid token'));
    }
    if (await isUserFlagged(user.id)) {
      logSocketAuthFailure(socket, 'account_restricted');
      return next(new Error(ACCOUNT_RESTRICTED_MESSAGE));
    }
    socket.user = user;
    next();
  });

  io.on('connection', (socket: AuthedSocket) => {
    const userId = socket.user!.id;
    const slog = socketLog(socket);

    socket.on('error', (err) => logSocketError(socket, err, 'socket_error'));

    void (async () => {
      try {
        await matchService.setUserOnline(userId, socket.id);
        await matchService.setUserFree(userId);
        await broadcastPresence(io);
        await sendChatInvites(io, userId);
        const freeIds = await matchService.getFreeUserIds();
        if (freeIds.filter((id) => id !== userId).length > 0) {
          socket.emit('chat_invite', {
            message: 'A user is online and available to chat',
            freeCount: freeIds.length,
          });
        }
      } catch (err) {
        logSocketError(socket, err, 'connection_setup');
      }
    })();

    socket.on('join_queue', safeSocketHandler(socket, 'join_queue', async () => {
      if (await isUserFlagged(userId)) {
        socket.emit('account_restricted', { message: ACCOUNT_RESTRICTED_MESSAGE });
        socket.disconnect(true);
        return;
      }
      await matchService.setUserOnline(userId, socket.id);
      await matchService.setUserFree(userId);

      const pending = await matchService.getMatchResult(userId);
      if (pending && (pending.mode === 'p2p' || pending.mode === 'ai_test')) {
        await deliverMatch(io, socket, userId, pending);
        return;
      }

      const result = await matchService.joinQueue(userId, socket.id);
      if (result && result.mode === 'ai_test') {
        await deliverMatch(io, socket, userId, result);
        return;
      }
      if (result && result.mode === 'p2p') {
        await deliverMatch(io, socket, userId, result);
        const peerPending = await matchService.getMatchResult(result.peer.id);
        if (peerPending?.mode === 'p2p') {
          const peerSocketId = await matchService.getSocketId(result.peer.id);
          if (peerSocketId && peerSocketId !== 'http-poll') {
            const peerSocket = io.sockets.sockets.get(peerSocketId) as AuthedSocket | undefined;
            if (peerSocket) await deliverMatch(io, peerSocket, result.peer.id, peerPending);
          }
        }
      } else {
        const pendingAgain = await matchService.peekMatchResult(userId);
        if (pendingAgain && (pendingAgain.mode === 'p2p' || pendingAgain.mode === 'ai_test')) {
          const consumed = await matchService.getMatchResult(userId);
          if (consumed) await deliverMatch(io, socket, userId, consumed);
        } else {
          socket.emit('queue_waiting', { message: 'Waiting for someone...' });
        }
        await sendChatInvites(io, userId);
        await broadcastPresence(io);
      }
    }));

    socket.on('leave_queue', safeSocketHandler(socket, 'leave_queue', async () => {
      await matchService.leaveQueue(userId);
      await broadcastPresence(io);
    }));

    socket.on('set_busy', safeSocketHandler(socket, 'set_busy', async () => {
      await matchService.setUserBusy(userId);
      await broadcastPresence(io);
    }));

    socket.on('set_free', safeSocketHandler(socket, 'set_free', async () => {
      await freeUser(io, userId);
    }));

    socket.on('join_room', safeSocketHandler(socket, 'join_room', async ({ roomId }: { roomId: string }) => {
      if (await rejectIfRestricted(socket, userId)) return;
      if (!roomId || typeof roomId !== 'string') {
        socket.emit('error_message', { error: 'Invalid room' });
        return;
      }
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat) {
        socket.emit('room_unavailable', { roomId });
        return;
      }
      if (!chatService.isChatParticipant(chat, userId)) {
        socket.emit('error_message', { error: 'Not authorized for this room' });
        return;
      }
      const peerId = chatService.peerIdFromChat(chat, userId);
      const messagingBlocked = peerId
        ? await chatService.isBlockedEitherWay(userId, peerId)
        : false;
      trackJoinedRoom(socket, roomId);
      // Opening a chat must not block Nest matching or other chats
      await matchService.setUserFree(userId);
      const messages = await chatService.getMessagesForChat(chat.id, userId);
      socket.emit('chat_history', { messages });
      socket.emit('chat_block_status', {
        roomId,
        blockedEitherWay: messagingBlocked,
        blockedByMe: peerId ? await chatService.hasBlocked(userId, peerId) : false,
      });
      if (chat.is_locked) {
        socket.emit('session_locked', {
          text: '🔒 Safe Zone — you both agreed to keep chatting. Timer paused.',
        });
      } else {
        const secs = await getSecondsLeft(roomId);
        socket.emit('timer_tick', { secondsLeft: secs });
      }

      socket.to(roomId).emit('peer_status', { userId, online: true });
      if (peerId) {
        const peerOnline = await matchService.isUserOnline(peerId);
        socket.emit('peer_status', { userId: peerId, online: peerOnline });
      }
    }));

    socket.on('send_message', safeSocketHandler(socket, 'send_message', async ({ roomId, text, type, replyTo, clientTempId }: {
      roomId: string;
      text: string;
      type?: string;
      replyTo?: { id: string; text: string; sender?: 'user' | 'matched' };
      clientTempId?: string;
    }) => {
      if (await rejectIfRestricted(socket, userId)) return;
      const tempId = typeof clientTempId === 'string' ? clientTempId.slice(0, 80) : undefined;
      if (!text?.trim() || /\d/.test(text)) {
        socket.emit('error_message', { error: 'Digits blocked or empty message', clientTempId: tempId });
        return;
      }
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat) {
        socket.emit('error_message', { error: 'Chat not available. Try again.', clientTempId: tempId });
        return;
      }
      if (!chatService.isChatParticipant(chat, userId)) {
        socket.emit('error_message', { error: 'Not authorized for this room', clientTempId: tempId });
        return;
      }
      if (await rejectIfMessagingBlocked(socket, userId, chat, tempId)) return;

      const replySnippet = replyTo?.id
        ? {
          id: String(replyTo.id),
          text: String(replyTo.text || '').slice(0, 120),
          sender: replyTo.sender === 'user' ? 'user' as const : 'matched' as const,
          senderId: replyTo.sender === 'user' ? userId : chatService.peerIdFromChat(chat, userId),
        }
        : null;
      const msg = await chatService.saveMessage(chat.id, userId, text, 'text', type === 'view-once', replySnippet);
      const payload = { ...msg, sender: 'user' as const, roomId, clientTempId: tempId };
      socket.emit('message_ack', payload);
      const forPeer = {
        ...payload,
        sender: 'matched' as const,
        // Flip the reply perspective for the receiver
        replyTo: msg.replyTo
          ? { ...msg.replyTo, sender: msg.replyTo.sender === 'user' ? 'matched' as const : 'user' as const }
          : undefined,
      };
      io.to(roomId).except(socket.id).emit('new_message', forPeer);
      await notifyPeerInbox(io, chat, userId, roomId, forPeer);

      if (chat.mode === 'ai_test') {
        socket.emit('typing', { active: true });
        const aiMsg = await chatService.generateAiResponse(chat.id, roomId, userId);
        socket.emit('typing', { active: false });
        if (aiMsg) socket.emit('new_message', { ...aiMsg, roomId });
      }
    }));

    socket.on('typing', ({ roomId, active }: { roomId: string; active: boolean }) => {
      socket.to(roomId).emit('typing', { active });
    });

    socket.on('messages_seen', safeSocketHandler(socket, 'messages_seen', async ({ roomId, messageIds }: {
      roomId: string;
      messageIds: string[];
    }) => {
      if (!roomId || !Array.isArray(messageIds) || messageIds.length === 0) return;
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat || !chatService.isChatParticipant(chat, userId)) return;
      const updated = await chatService.markMessagesSeenByReader(userId, messageIds);
      if (!updated.length) return;
      // Notify peer in-room (live ticks) — history also carries status on next join
      socket.to(roomId).emit('messages_seen', { messageIds: updated });
      const peerId = chatService.peerIdFromChat(chat, userId);
      if (peerId) {
        const peerSid = await matchService.getSocketId(peerId);
        if (peerSid) {
          io.to(peerSid).emit('messages_seen', { messageIds: updated, roomId });
        }
      }
    }));

    socket.on('decision', safeSocketHandler(socket, 'decision', async ({ roomId, decision }: { roomId: string; decision: 'agree' | 'skip' }) => {
      if (await rejectIfRestricted(socket, userId)) return;
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat) return;
      if (!chatService.isChatParticipant(chat, userId)) {
        socket.emit('error_message', { error: 'Not authorized for this room' });
        return;
      }

      if (decision === 'skip') {
        const peerId = chatService.peerIdFromChat(chat, userId);
        if (peerId) await matchService.addCooldown(userId, peerId);
        await chatService.wipeChat(chat.id, roomId);
        clearRoomTimer(roomId);
        io.to(roomId).emit('session_wiped', { reason: 'skip' });
        if (chat.user_a_id) await freeUser(io, chat.user_a_id);
        if (chat.user_b_id) await freeUser(io, chat.user_b_id);
        return;
      }

      const result = await chatService.recordDecision(roomId, userId, 'agree');
      if (result.locked) {
        clearRoomTimer(roomId);
        const peerId = chatService.peerIdFromChat(chat, userId);
        if (peerId) await matchService.clearCooldown(userId, peerId);
        io.to(roomId).emit('session_locked', {
          text: '🔒 Safe Zone — you both agreed to keep chatting. Timer paused.',
        });
      } else {
        socket.to(roomId).emit('peer_continue_request', {
          message: 'Would you like to continue chat?',
        });
        socket.emit('continue_waiting', {
          message: 'Waiting for them to continue...',
        });
      }
    }));

    socket.on('send_gift', safeSocketHandler(socket, 'send_gift', async ({ roomId, amount }: { roomId: string; amount: number }) => {
      if (await rejectIfRestricted(socket, userId)) return;
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat || chat.mode !== 'p2p') {
        socket.emit('error_message', { error: 'Gift could not be sent right now. Please try again.' });
        return;
      }
      if (!chatService.isChatParticipant(chat, userId)) {
        socket.emit('error_message', { error: 'Not authorized for this room' });
        return;
      }
      if (await rejectIfMessagingBlocked(socket, userId, chat)) return;
      const receiverId = chatService.peerIdFromChat(chat, userId);
      if (!receiverId) return;

      const giftAmount = Math.floor(Number(amount));
      const result = await coinService.transferGift(userId, receiverId, giftAmount);
      if (!result.ok) {
        socket.emit('error_message', { error: result.error || 'Could not send gift' });
        return;
      }

      const msgText = `[GIFT] ${giftAmount} coins`;
      const msg = await chatService.saveMessage(chat.id, userId, msgText, 'text');
      const payload = { ...msg, sender: 'user' as const, roomId };
      socket.emit('message_ack', payload);
      socket.emit('gift_sent', { balance: result.balance, amount: giftAmount });
      const forPeer = { ...payload, sender: 'matched' as const };
      io.to(roomId).except(socket.id).emit('new_message', forPeer);
      await notifyPeerInbox(io, chat, userId, roomId, forPeer);

      const recvSid = await matchService.getSocketId(receiverId);
      if (recvSid && recvSid !== 'http-poll') {
        io.to(recvSid).emit('coins_updated', { balance: result.receiverBalance });
      }
    }));

    socket.on('delete_message', safeSocketHandler(socket, 'delete_message', async ({ messageId, scope, roomId }: { messageId: string; scope: 'me' | 'everyone'; roomId?: string }) => {
      if (await rejectIfRestricted(socket, userId)) return;
      if (scope !== 'me' && scope !== 'everyone') return;
      const ok = await chatService.deleteMessage(messageId, userId, scope);
      if (!ok) {
        socket.emit('error_message', { error: 'Cannot delete that message' });
        return;
      }
      socket.emit('message_deleted', { messageId, scope });
      const targetRoom = roomId || socket.roomId;
      if (scope === 'everyone' && targetRoom) {
        socket.to(targetRoom).emit('message_deleted', { messageId, scope });
      }
    }));

    socket.on('view_once_opened', safeSocketHandler(socket, 'view_once_opened', async ({ messageId, roomId }: { messageId: string; roomId?: string }) => {
      if (await rejectIfRestricted(socket, userId)) return;
      const ok = await chatService.markViewOnceRead(messageId, userId);
      if (!ok) return;
      const targetRoom = roomId || socket.roomId;
      if (targetRoom) socket.to(targetRoom).emit('view_once_opened', { messageId });
    }));

    socket.on('extend_timer', safeSocketHandler(socket, 'extend_timer', async ({ roomId }: { roomId: string }) => {
      if (await rejectIfRestricted(socket, userId)) return;
      if (!roomId || typeof roomId !== 'string') return;
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat || chat.is_locked || !chatService.isChatParticipant(chat, userId)) {
        socket.emit('error_message', { error: 'Cannot extend this chat' });
        return;
      }
      const result = await extendRoomTimer(roomId, EXTENSION_SECONDS);
      if (!result.ok) {
        socket.emit('error_message', { error: result.error || 'Could not extend timer' });
        return;
      }
      io.to(roomId).emit('timer_extended', {
        secondsLeft: result.secondsLeft,
        extraSeconds: EXTENSION_SECONDS,
      });
      io.to(roomId).emit('timer_tick', { secondsLeft: result.secondsLeft });
    }));

    socket.on('disconnect', safeSocketHandler(socket, 'disconnect', async (reason: string) => {
      slog.info({ reason }, 'Socket disconnected');
      const rooms = socket.roomIds?.size
        ? [...socket.roomIds]
        : (socket.roomId ? [socket.roomId] : []);
      for (const rid of rooms) {
        socket.to(rid).emit('peer_status', { userId, online: false });
      }
      await matchService.setUserOffline(userId);
      await broadcastPresence(io);
    }));
  });
}
