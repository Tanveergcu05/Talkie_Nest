import type { Server } from 'socket.io';
import { logger } from '../logging/logger.js';
import { getUserRowById } from '../services/authService.js';
import * as chatService from '../services/chatService.js';
import * as matchService from '../services/matchService.js';
import * as pushService from '../services/pushService.js';

function inboxPreview(text: string, type?: string, mediaType?: string): string {
  if (type === 'view-once') return '👁️ View once';
  if (type === 'image' || mediaType === 'image') return '📷 Photo';
  if (type === 'video' || mediaType === 'video') return '🎬 Video';
  if (type === 'audio' || mediaType === 'audio') return '🎤 Voice message';
  if (text?.startsWith('[GIFT]')) return text.replace('[GIFT]', '🎁').trim();
  if (text?.startsWith('[GAME]')) return text.replace('[GAME]', '🎲').trim().slice(0, 80);
  return (text || 'New message').slice(0, 80);
}

/** Deliver to peer's personal socket so unread badges work even if they aren't in the room.
 *  Also sends a push when the peer is offline or not currently inside this chat room.
 */
export async function notifyPeerInbox(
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
