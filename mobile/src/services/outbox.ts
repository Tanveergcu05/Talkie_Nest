import type { ChatMessage } from '../types';
import { getChatHistory, mergeChatMessages, updateSavedMessages } from './chatHistoryService';
import { sendSocketMessage } from './socketService';

/** Written by this person, and not yet on the server. */
export function isWaitingToSend(m: ChatMessage): boolean {
  return m.sender === 'user' && m.status === 'pending' && (!m.type || m.type === 'text');
}

/**
 * Sends the texts written without internet, in chats that are not open now. The saved chats are
 * the outbox, so this also works after the app was closed. The server stores a repeat only once.
 */
export async function sendWaitingMessages(openRoomId?: string): Promise<void> {
  for (const chat of await getChatHistory()) {
    if (!chat.roomId || chat.isAiChat || chat.roomId === openRoomId) continue;
    for (const m of chat.messages.filter(isWaitingToSend)) {
      sendSocketMessage(chat.roomId, m.text, undefined, m.replyTo, m.clientTempId || m.id);
    }
  }
}

/** The server has the message: the saved chat shows it as sent. */
export async function recordSent(ack: ChatMessage & { roomId?: string }): Promise<void> {
  const { roomId, ...message } = ack;
  if (!roomId || !message.clientTempId) return;
  await updateSavedMessages(roomId, (saved) => mergeChatMessages(saved, [{ ...message, sender: 'user' }]));
}

/** The server refused the message, for example because the chat ended. It is not sent again by itself. */
export async function recordRefused(clientTempId: string): Promise<void> {
  const chats = await getChatHistory();
  const chat = chats.find((c) => c.messages.some((m) => m.id === clientTempId));
  if (!chat?.roomId) return;
  await updateSavedMessages(chat.roomId, (saved) => saved.map((m) => (
    m.id === clientTempId && m.status === 'pending' ? { ...m, status: 'failed' } : m
  )));
}
