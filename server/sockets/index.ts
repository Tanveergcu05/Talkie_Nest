import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { verifyToken } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';
import { isChildAbuse, maskAbuse } from '../utils/contentModeration.js';
import { checkSession, getRestrictionMessage, isUserFlagged } from '../services/accountService.js';
import * as matchService from '../services/matchService.js';
import * as chatService from '../services/chatService.js';
import * as coinService from '../services/coinService.js';
import * as pushService from '../services/pushService.js';
import { looksLikePhoneNumber, numberPiece } from '../utils/contactFilter.js';
import { deliverMatch } from './matchDelivery.js';
import {
  clearAllRoomTimers, clearRoomTimer, ensureRoomTimer, resumeRoomTimers, setWipedHandler,
} from './roomTimers.js';
import { getUserRowById } from '../services/authService.js';
import {
  AuthedSocket,
  logSocketAuthFailure,
  logSocketError,
  safeSocketHandler,
  socketLog,
} from './socketLogger.js';

/** An invite covers the screen, so nobody gets one more often than this. */
const INVITE_INTERVAL_MS = 3 * 60_000;
const lastInviteAt = new Map<string, number>();

function inboxPreview(text: string, type?: string, mediaType?: string): string {
  if (type === 'image' || mediaType === 'image') return '📷 Photo';
  if (type === 'video' || mediaType === 'video') return '🎬 Video';
  if (type === 'audio' || mediaType === 'audio') return '🎤 Voice message';
  if (type === 'view-once') return '👁️ View once';
  if (text?.startsWith('[GIFT]')) return text.replace('[GIFT]', '🎁').trim();
  return (text || 'New message').slice(0, 80);
}

const MAX_MESSAGE_LENGTH = 4000;

/** More than fast typing ever needs, and enough for texts that waited for the internet. */
const MESSAGE_LIMIT = 30;
const MESSAGE_WINDOW_MS = 10_000;
const sentLately = new Map<string, { count: number; since: number }>();

function sendsTooFast(userId: string): boolean {
  const now = Date.now();
  if (sentLately.size > 5000) {
    for (const [id, w] of sentLately) if (now - w.since >= MESSAGE_WINDOW_MS) sentLately.delete(id);
  }
  const current = sentLately.get(userId);
  if (!current || now - current.since >= MESSAGE_WINDOW_MS) {
    sentLately.set(userId, { count: 1, since: now });
    return false;
  }
  current.count += 1;
  return current.count > MESSAGE_LIMIT;
}

/** The phone draws text that starts with this mark as a coin transfer, so only a real gift may carry it. */
const GIFT_MARK = '[GIFT]';

function withoutGiftMark(text: string): string {
  return text.replace(/^(\s*\[GIFT\])+\s*/i, '');
}

/** Number pieces each sender typed one after another ("0301", then "2345678"). */
const numberPieces = new Map<string, { digits: string; at: number }>();
const PIECE_WINDOW_MS = 60_000;

function isSplitPhoneNumber(key: string, text: string): boolean {
  const now = Date.now();
  const piece = numberPiece(text);
  const last = numberPieces.get(key);
  if (!piece) {
    numberPieces.delete(key);
    return false;
  }
  const digits = last && now - last.at < PIECE_WINDOW_MS ? last.digits + piece : piece;
  if (looksLikePhoneNumber(digits)) return true;
  if (numberPieces.size > 5000) numberPieces.clear();
  numberPieces.set(key, { digits, at: now });
  return false;
}

const BLOCKED_MESSAGE_ERROR = 'You cannot message this user';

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
  chat: { id: string; user_a_id: string; user_b_id: string | null; is_locked: boolean },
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

  // Always sent: a phone that has just reconnected is in this room before it counts as connected.
  io.to(matchService.userRoom(peerId)).emit('inbox_message', {
    roomId,
    chatId: chat.id,
    isLocked: chat.is_locked,
    fromUserId: senderId,
    fromName,
    fromGender: sender?.gender || undefined,
    fromAge: sender?.age || undefined,
    preview,
    message: { ...message, sender: 'matched', roomId },
  });

  // Offline peer → Expo push (online peers get local alert via inbox_message on device)
  if (!await matchService.isUserConnected(peerId)) {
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

/** Someone pressed Continue and left the screen: put the chat in their list now that it is kept. */
async function announceKept(
  io: Server,
  chat: { id: string; user_a_id: string; user_b_id: string | null },
  userId: string,
  roomId: string,
): Promise<void> {
  const peerId = chatService.peerIdFromChat(chat, userId);
  if (!peerId) return;
  await notifyPeerInbox(io, { ...chat, is_locked: true }, userId, roomId, {
    id: `kept-${chat.id}`,
    type: 'system',
    text: 'You both chose to continue. This chat is saved.',
    createdAt: new Date().toISOString(),
  });
}

async function broadcastPresence(io: Server) {
  const onlineCount = await matchService.getOnlineCount();
  const freeIds = await matchService.getFreeUserIds();
  io.emit('presence_update', {
    onlineCount,
    freeCount: freeIds.length,
  });
}

/** Tell free users that this person is searching right now, so that connecting really finds someone. */
async function announceSearch(io: Server, searcherId: string) {
  const freeIds = await matchService.getFreeUserIds();

  const now = Date.now();
  for (const id of freeIds) {
    if (id === searcherId) continue;
    if (now - (lastInviteAt.get(id) ?? 0) < INVITE_INTERVAL_MS) continue;
    if (!(await matchService.isUserConnected(id))) continue;
    if (await chatService.isBlockedEitherWay(searcherId, id)) continue;

    lastInviteAt.set(id, now);
    io.to(matchService.userRoom(id)).emit('chat_invite', {
      message: 'Someone is looking for a chat right now',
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
  await broadcastPresence(io);
}

/** End an unlocked or skipped chat for both people. */
function announceWiped(io: Server, roomId: string, reason: 'skip', userIds: (string | null)[]): void {
  clearRoomTimer(roomId);
  // Also to each person directly: a phone that just reconnected may not be back in the room yet.
  const people = userIds.filter((id): id is string => !!id).map(matchService.userRoom);
  io.to([roomId, ...people]).emit('session_wiped', { roomId, reason });
  io.in(roomId).socketsLeave(roomId);
}

/** Keep this server's connections marked online, and pick up timers nobody is running. */
function startMaintenance(io: Server, httpServer: HttpServer): void {
  const run = async () => {
    try {
      await matchService.refreshConnections(
        [...io.sockets.sockets.values()].flatMap((socket: AuthedSocket) => (
          socket.user ? [{ userId: socket.user.id, socketId: socket.id }] : []
        )),
      );
      await resumeRoomTimers(io);
    } catch (err) {
      logger.warn({ err }, 'Presence refresh failed, trying again soon');
    }
  };
  void run();
  const timer = setInterval(run, matchService.PRESENCE_REFRESH_MS);
  timer.unref();
  httpServer.once('close', () => {
    clearInterval(timer);
    clearAllRoomTimers();
  });
}

export function setupSockets(io: Server, httpServer: HttpServer): void {
  setWipedHandler(async (userIds) => {
    for (const id of userIds) await freeUser(io, id);
  });
  startMaintenance(io, httpServer);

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
    const session = await checkSession(user);
    if (session === 'ended') {
      logSocketAuthFailure(socket, 'session_ended');
      return next(new Error('Session ended'));
    }
    if (session === 'restricted') {
      logSocketAuthFailure(socket, 'account_restricted');
      return next(new Error(await getRestrictionMessage(user.id)));
    }
    socket.user = user;
    next();
  });

  io.on('connection', (socket: AuthedSocket) => {
    const userId = socket.user!.id;
    const slog = socketLog(socket);

    socket.on('error', (err) => logSocketError(socket, err, 'socket_error'));

    void socket.join(matchService.userRoom(userId));

    void (async () => {
      try {
        await matchService.setUserOnline(userId, socket.id);
        await matchService.setUserFree(userId);
        await broadcastPresence(io);
        const kept = await chatService.getRecentKeptChats(userId);
        if (kept.length > 0) socket.emit('kept_chats', kept);
        // Friends with this chat open right now see "Online" at once.
        const keptRooms = await chatService.getKeptRoomIds(userId);
        if (keptRooms.length > 0) socket.to(keptRooms).emit('peer_status', { userId, online: true });
        for (const { roomId, senderId, messageIds } of await chatService.markWaitingMessagesDelivered(userId)) {
          io.to(matchService.userRoom(senderId)).emit('messages_delivered', { roomId, messageIds });
        }
      } catch (err) {
        logSocketError(socket, err, 'connection_setup');
      }
    })();

    socket.on('join_queue', safeSocketHandler(socket, 'join_queue', async () => {
      if (await isUserFlagged(userId)) {
        socket.emit('account_restricted', { message: await getRestrictionMessage(userId) });
        socket.disconnect(true);
        return;
      }
      await matchService.setUserOnline(userId, socket.id);
      await matchService.setUserFree(userId);

      const result = await matchService.getMatchResult(userId) ?? await matchService.joinQueue(userId);
      if (result) {
        await deliverMatch(io, userId, result);
      } else {
        socket.emit('queue_waiting', { message: 'Waiting for someone...' });
        await announceSearch(io, userId);
      }
      await broadcastPresence(io);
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
      await socket.join(roomId);
      socket.roomId = roomId;
      // Opening a chat must not block Nest matching or other chats
      await matchService.setUserFree(userId);
      const messages = await chatService.getMessagesForChat(chat.id, userId);
      socket.emit('chat_history', { roomId, messages });
      socket.emit('chat_block_status', {
        roomId,
        blockedEitherWay: messagingBlocked,
        blockedByMe: peerId ? await chatService.hasBlocked(userId, peerId) : false,
      });
      if (chat.is_locked) {
        socket.emit('session_locked', {
          roomId,
          text: '🔒 Safe Zone — you both agreed to keep chatting. Timer paused.',
        });
      } else {
        const secondsLeft = ensureRoomTimer(io, chat);
        if (secondsLeft !== null) {
          socket.emit('timer_tick', { roomId, secondsLeft, extensionCount: chat.extension_count ?? 0 });
        }
        // Back after a lost connection: what each person already chose.
        const isA = chat.user_a_id === userId;
        if (isA ? chat.user_a_agreed : chat.user_b_agreed) {
          socket.emit('continue_waiting', { roomId, message: 'Waiting for them to continue...' });
        } else if (isA ? chat.user_b_agreed : chat.user_a_agreed) {
          socket.emit('peer_continue_request', { roomId, message: 'Would you like to continue chat?' });
        }
      }

      socket.to(roomId).emit('peer_status', { userId, online: true });
      if (peerId) {
        const peerOnline = await matchService.isUserOnline(peerId);
        socket.emit('peer_status', { userId: peerId, online: peerOnline });
      }
    }));

    // One after the other: many messages arrive at once when a phone comes back online.
    let lastSend: Promise<unknown> = Promise.resolve();
    const inOrder = <T>(handler: (data: T) => Promise<void>) => (data: T) => {
      const done = lastSend.then(() => handler(data));
      lastSend = done.catch(() => {});
      return done;
    };

    socket.on('send_message', safeSocketHandler(socket, 'send_message', inOrder(async ({ roomId, text: typed, type, replyTo, clientTempId }: {
      roomId: string;
      text: string;
      type?: string;
      replyTo?: { id: string; text: string; sender?: 'user' | 'matched' };
      clientTempId?: string;
    }) => {
      const tempId = typeof clientTempId === 'string' ? clientTempId.slice(0, 80) : undefined;
      if (sendsTooFast(userId)) {
        socket.emit('error_message', { error: 'You are sending messages too fast. Please wait a moment.', clientTempId: tempId });
        return;
      }
      const text = typeof typed === 'string' ? withoutGiftMark(typed) : '';
      const chat = typeof roomId === 'string' ? await chatService.getChatByRoom(roomId) : null;
      const isParticipant = !!chat && chatService.isChatParticipant(chat, userId);
      const alreadySent = isParticipant && tempId
        ? await chatService.findSentMessage(chat.id, userId, tempId)
        : null;
      if (alreadySent) {
        socket.emit('message_ack', { ...alreadySent, roomId, clientTempId: tempId });
        return;
      }
      if (!text.trim()) {
        socket.emit('error_message', { error: 'Message is empty', clientTempId: tempId });
        return;
      }
      if (text.length > MAX_MESSAGE_LENGTH) {
        socket.emit('error_message', { error: 'Message is too long', clientTempId: tempId });
        return;
      }
      if (looksLikePhoneNumber(text) || isSplitPhoneNumber(`${userId}:${roomId}`, text)) {
        socket.emit('error_message', { error: 'Phone numbers are not allowed for your safety.', clientTempId: tempId });
        return;
      }
      if (isChildAbuse(text)) {
        socket.emit('error_message', { error: 'This message is not allowed.', clientTempId: tempId });
        await chatService.fileSafetyReport(userId, text);
        return;
      }
      if (!chat) {
        socket.emit('error_message', { error: 'Chat not available. Try again.', clientTempId: tempId });
        return;
      }
      if (!isParticipant) {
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
      const msg = await chatService.saveMessage(chat.id, userId, maskAbuse(text), 'text', type === 'view-once', replySnippet, tempId)
        .catch((err) => {
          // The phone's previous connection stored this message a moment ago.
          if ((err as { code?: string }).code === '23505') return null;
          throw err;
        });
      if (!msg) {
        socket.emit('message_ack', { ...await chatService.findSentMessage(chat.id, userId, tempId!), roomId, clientTempId: tempId });
        return;
      }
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
        socket.emit('typing', { roomId, active: true });
        const aiMsg = await chatService.generateAiResponse(chat.id, roomId, userId);
        socket.emit('typing', { roomId, active: false });
        if (aiMsg) socket.emit('new_message', { ...aiMsg, roomId });
      }
    })));

    socket.on('typing', safeSocketHandler(socket, 'typing', async ({ roomId, active }: { roomId: string; active: boolean }) => {
      // Joining a room already checked that this user belongs to the chat.
      if (typeof roomId !== 'string' || !socket.rooms.has(roomId)) return;
      socket.to(roomId).emit('typing', { roomId, active: !!active });
    }));

    socket.on('messages_delivered', safeSocketHandler(socket, 'messages_delivered', async ({ roomId, messageIds }: {
      roomId: string;
      messageIds: string[];
    }) => {
      if (typeof roomId !== 'string' || !Array.isArray(messageIds) || messageIds.length === 0) return;
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat || !chatService.isChatParticipant(chat, userId)) return;
      const updated = await chatService.markMessagesDelivered(chat.id, userId, messageIds);
      const peerId = chatService.peerIdFromChat(chat, userId);
      if (updated.length && peerId) {
        io.to(matchService.userRoom(peerId)).emit('messages_delivered', { messageIds: updated, roomId });
      }
    }));

    socket.on('messages_seen', safeSocketHandler(socket, 'messages_seen', async ({ roomId, messageIds }: {
      roomId: string;
      messageIds: string[];
    }) => {
      if (!roomId || !Array.isArray(messageIds) || messageIds.length === 0) return;
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat || !chatService.isChatParticipant(chat, userId)) return;
      const updated = await chatService.markMessagesSeenByReader(chat.id, userId, messageIds);
      if (!updated.length) return;
      // Notify peer in-room (live ticks) — history also carries status on next join
      socket.to(roomId).emit('messages_seen', { messageIds: updated, roomId });
      const peerId = chatService.peerIdFromChat(chat, userId);
      if (peerId) {
        io.to(matchService.userRoom(peerId)).emit('messages_seen', { messageIds: updated, roomId });
      }
    }));

    socket.on('decision', safeSocketHandler(socket, 'decision', async ({ roomId, decision }: { roomId: string; decision: 'agree' | 'skip' | 'leave' }) => {
      const chat = await chatService.getChatByRoom(roomId);
      if (!chat) {
        // The other person left first. Without an answer this phone would wait for them forever.
        if (decision === 'agree') socket.emit('room_unavailable', { roomId });
        return;
      }
      if (!chatService.isChatParticipant(chat, userId)) {
        socket.emit('error_message', { error: 'Not authorized for this room' });
        return;
      }

      // Both kept this chat, so one person alone cannot delete it. The app also sends a skip
      // after Block and after Report, and unblocking must find the chat again.
      if (decision !== 'agree' && chat.is_locked) return;
      // Closing the chat screen is a skip too.
      if (decision === 'skip' || decision === 'leave') {
        const peerId = chatService.peerIdFromChat(chat, userId);
        if (peerId) await matchService.addCooldown(userId, peerId);
        await chatService.wipeChat(chat.id, roomId);
        announceWiped(io, roomId, 'skip', [chat.user_a_id, chat.user_b_id]);
        if (chat.user_a_id) await freeUser(io, chat.user_a_id);
        if (chat.user_b_id) await freeUser(io, chat.user_b_id);
        return;
      }

      if (decision !== 'agree') return;
      const result = await chatService.recordDecision(roomId, userId, 'agree');
      if (chat.mode === 'p2p' && !result.wiped) await coinService.unlockWelcomeBonus(userId);
      if (result.locked) {
        clearRoomTimer(roomId);
        const peerId = chatService.peerIdFromChat(chat, userId);
        if (peerId) await matchService.clearCooldown(userId, peerId);
        io.to(roomId).emit('session_locked', {
          roomId,
          text: '🔒 Safe Zone — you both agreed to keep chatting. Timer paused.',
        });
        await announceKept(io, chat, userId, roomId);
      } else if (result.wiped) {
        socket.emit('room_unavailable', { roomId });
      } else {
        socket.to(roomId).emit('peer_continue_request', {
          roomId,
          message: 'Would you like to continue chat?',
        });
        socket.emit('continue_waiting', {
          roomId,
          message: 'Waiting for them to continue...',
        });
      }
    }));

    socket.on('extend_chat', safeSocketHandler(socket, 'extend_chat', async ({ roomId }: { roomId: string }) => {
      if (typeof roomId !== 'string') return;
      const extended = await chatService.extendChat(roomId, userId);
      if (!extended) {
        // Not theirs, already locked, no extensions left, or the other person extended it first.
        const chat = await chatService.getChatByRoom(roomId);
        if (!chat) socket.emit('room_unavailable', { roomId });
        return;
      }
      io.to(roomId).emit('chat_extended', {
        roomId,
        secondsLeft: ensureRoomTimer(io, extended),
        extensionCount: extended.extension_count,
      });
    }));

    socket.on('send_gift', safeSocketHandler(socket, 'send_gift', async ({ roomId, amount }: { roomId: string; amount: number }) => {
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

      const msgText = `${GIFT_MARK} ${giftAmount} coins`;
      const msg = await chatService.saveMessage(chat.id, userId, msgText, 'text');
      const payload = { ...msg, sender: 'user' as const, roomId };
      socket.emit('message_ack', payload);
      socket.emit('gift_sent', { balance: result.balance, amount: giftAmount });
      const forPeer = { ...payload, sender: 'matched' as const };
      io.to(roomId).except(socket.id).emit('new_message', forPeer);
      await notifyPeerInbox(io, chat, userId, roomId, forPeer);

      io.to(matchService.userRoom(receiverId)).emit('coins_updated', { balance: result.receiverBalance });
    }));

    socket.on('delete_message', safeSocketHandler(socket, 'delete_message', async ({ messageId, scope }: { messageId: string; scope: 'me' | 'everyone' }) => {
      const roomId = await chatService.deleteMessage(messageId, userId, scope === 'everyone' ? 'everyone' : 'me');
      if (!roomId) return;
      socket.emit('message_deleted', { messageId, scope });
      if (scope === 'everyone') {
        socket.to(roomId).emit('message_deleted', { messageId, scope });
      }
    }));

    socket.on('view_once_opened', safeSocketHandler(socket, 'view_once_opened', async ({ messageId }: { messageId: string }) => {
      const roomId = await chatService.markViewOnceRead(messageId, userId);
      if (roomId) socket.to(roomId).emit('view_once_opened', { messageId });
    }));

    // 'disconnecting' still knows which rooms the socket was in.
    socket.on('disconnecting', safeSocketHandler(socket, 'disconnecting', async (reason: string) => {
      slog.info({ reason }, 'Socket disconnected');
      const rooms = [...socket.rooms].filter((r) => r !== socket.id && r !== matchService.userRoom(userId));
      await matchService.removeConnection(userId, socket.id);

      // A short grace period hides network blips: the app reconnects within a second or two.
      if (env.reconnectGraceSeconds > 0) {
        await new Promise((r) => setTimeout(r, env.reconnectGraceSeconds * 1000).unref());
      }
      if (await matchService.isUserConnected(userId)) return;
      await matchService.setUserOffline(userId);
      for (const roomId of rooms) {
        io.to(roomId).emit('peer_status', { userId, online: false });
      }
      await broadcastPresence(io);
    }));
  });
}
