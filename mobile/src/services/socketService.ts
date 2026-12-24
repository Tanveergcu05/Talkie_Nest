import { io, Socket } from 'socket.io-client';
import { getWsUrl, hasOtherServerAddress, resolveApiBaseUrl, resetApiBaseUrl } from '../config';
import { getToken } from './apiClient';
import { MatchResult } from './matchApi';
import { ChatMessage } from '../types';

type EventCallback = (...args: unknown[]) => void;

let socket: Socket | null = null;
let connectPromise: Promise<Socket> | null = null;
/** Every screen's listeners. They outlive a socket, so replacing it never leaves a chat deaf. */
const listeners = new Map<string, Set<EventCallback>>();
const CONNECT_TIMEOUT_MS = 10_000;

function openSocket(url: string, token: string): Socket {
  const next = io(url, {
    transports: ['websocket', 'polling'],
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });
  for (const [event, callbacks] of listeners) {
    for (const cb of callbacks) next.on(event, cb);
  }
  // The socket itself only retries the address it was opened with.
  let failures = 0;
  next.on('connect', () => { failures = 0; });
  next.on('connect_error', () => {
    failures += 1;
    if (failures >= 2 && next === socket && !connectPromise && hasOtherServerAddress()) {
      connectSocket().catch(() => {});
    }
  });
  return next;
}

function closeSocket(): void {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}

/** Resolves on connect; rejects on the first error or after a timeout. The socket keeps retrying. */
function waitForConnect(target: Socket): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const done = (finish: () => void) => {
      clearTimeout(timeout);
      target.off('connect', onConnect);
      target.off('connect_error', onError);
      finish();
    };
    const onConnect = () => done(() => resolve(target));
    const onError = (err: Error) => done(() => reject(err));
    const timeout = setTimeout(() => done(() => reject(new Error('Socket connect timeout'))), CONNECT_TIMEOUT_MS);
    target.once('connect', onConnect);
    target.once('connect_error', onError);
  });
}

async function connect(): Promise<Socket> {
  const token = await getToken();
  if (!token) throw new Error('Not logged in');

  await resolveApiBaseUrl();
  let url = getWsUrl();
  closeSocket();
  socket = openSocket(url, token);
  try {
    return await waitForConnect(socket);
  } catch (err) {
    // The server may have moved to another address: look once more, else keep retrying this one.
    resetApiBaseUrl();
    await resolveApiBaseUrl().catch(() => {});
    if (getWsUrl() === url) throw err;
    url = getWsUrl();
    closeSocket();
    socket = openSocket(url, token);
    return waitForConnect(socket);
  }
}

export function connectSocket(): Promise<Socket> {
  if (socket?.connected) return Promise.resolve(socket);
  connectPromise ??= connect().finally(() => { connectPromise = null; });
  return connectPromise;
}

export function getSocket(): Socket | null {
  return socket;
}

/** Log out: drop the connection. Screens remove their own listeners when they unmount. */
export function disconnectSocket(): void {
  connectPromise = null;
  closeSocket();
}

export function onSocket(event: string, cb: EventCallback): void {
  const callbacks = listeners.get(event) ?? new Set<EventCallback>();
  if (callbacks.has(cb)) return;
  callbacks.add(cb);
  listeners.set(event, callbacks);
  socket?.on(event, cb);
}

export function offSocket(event: string, cb: EventCallback): void {
  listeners.get(event)?.delete(cb);
  socket?.off(event, cb);
}

/** Returns false if the socket is missing/disconnected (emit was not sent). */
export function emitSocket(event: string, data?: unknown): boolean {
  if (!socket?.connected) return false;
  socket.emit(event, data);
  return true;
}

export function joinQueue(): void {
  emitSocket('join_queue');
}

export function leaveQueue(): void {
  emitSocket('leave_queue');
}

export function setBusy(): void {
  emitSocket('set_busy');
}

export function setFree(): void {
  emitSocket('set_free');
}


export function joinRoom(roomId: string): void {
  if (!roomId) return;
  emitSocket('join_room', { roomId });
}

export function sendSocketMessage(
  roomId: string,
  text: string,
  type?: string,
  replyTo?: { id: string; text: string; sender: 'user' | 'matched' },
  clientTempId?: string,
): boolean {
  if (!roomId) return false;
  return emitSocket('send_message', { roomId, text, type, replyTo, clientTempId });
}

export function isSocketConnected(): boolean {
  return !!socket?.connected;
}

export function emitTyping(roomId: string, active: boolean): void {
  if (!roomId) return;
  emitSocket('typing', { roomId, active });
}

/** This phone got the messages, also when their chat is not open. */
export function markMessagesDelivered(roomId: string, messageIds: string[]): void {
  if (!roomId || messageIds.length === 0) return;
  emitSocket('messages_delivered', { roomId, messageIds });
}

export function markMessagesSeen(roomId: string, messageIds: string[]): void {
  if (!roomId || messageIds.length === 0) return;
  emitSocket('messages_seen', { roomId, messageIds });
}

/** 'leave' is a skip that never touches a chat both people kept. */
export function sendDecision(roomId: string, decision: 'agree' | 'skip' | 'leave'): void {
  if (!roomId) return;
  if (emitSocket('decision', { roomId, decision })) return;
  // The other person waits for this answer, so send it as soon as the connection is back.
  connectSocket().then(() => emitSocket('decision', { roomId, decision })).catch(() => {});
}

/** Ask for five more minutes. The server answers both people with 'chat_extended'. */
export function extendChat(roomId: string): boolean {
  if (!roomId) return false;
  return emitSocket('extend_chat', { roomId });
}

export function sendGift(roomId: string, amount: number): boolean {
  if (!roomId) return false;
  return emitSocket('send_gift', { roomId, amount });
}

export function deleteSocketMessage(messageId: string, scope: 'me' | 'everyone'): void {
  emitSocket('delete_message', { messageId, scope });
}

export function reportUser(reportedUserId: string, chatId: string, reason: string): Promise<void> {
  return import('./apiClient').then(({ apiFetch }) =>
    apiFetch('/api/chat/report', {
      method: 'POST',
      body: JSON.stringify({
        reportedUserId,
        chatId: chatId || undefined,
        reason,
      }),
    }),
  );
}

export function blockUser(blockedUserId: string): Promise<void> {
  return import('./apiClient').then(({ apiFetch }) =>
    apiFetch('/api/chat/block', {
      method: 'POST',
      body: JSON.stringify({ blockedUserId }),
    }),
  );
}

export function unblockUser(blockedUserId: string): Promise<void> {
  return import('./apiClient').then(({ apiFetch }) =>
    apiFetch('/api/chat/unblock', {
      method: 'POST',
      body: JSON.stringify({ blockedUserId }),
    }),
  );
}

export function fetchBlockedUserIds(): Promise<string[]> {
  return import('./apiClient').then(({ apiFetch }) =>
    apiFetch<{ blockedUserIds: string[] }>('/api/chat/blocked').then((r) => r.blockedUserIds || []),
  );
}

export function fetchBlockStatus(peerId: string): Promise<{ blockedByMe: boolean; blockedEitherWay: boolean }> {
  return import('./apiClient').then(({ apiFetch }) =>
    apiFetch<{ blockedByMe: boolean; blockedEitherWay: boolean }>(`/api/chat/blocked/${peerId}`),
  );
}

export type { MatchResult, ChatMessage };
