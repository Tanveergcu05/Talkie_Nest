import { io, Socket } from 'socket.io-client';
import { getWsUrl, resolveApiBaseUrl, resetApiBaseUrl } from '../config';
import { getToken } from './apiClient';
import { MatchResult } from './matchApi';
import { ChatMessage } from '../types';

type EventCallback = (...args: unknown[]) => void;

let socket: Socket | null = null;
let connectPromise: Promise<Socket> | null = null;
/** Survives socket recreate / reconnect so React handlers are not dropped. */
const registeredListeners: Array<{ event: string; cb: EventCallback }> = [];
let desiredRoomId: string | null = null;
let roomJoinedForSocket: Socket | null = null;

function bindRegisteredListeners(target: Socket | null = socket): void {
  if (!target) return;
  for (const { event, cb } of registeredListeners) {
    target.on(event, cb);
  }
}

function rejoinDesiredRoom(): void {
  if (!desiredRoomId || !socket?.connected) return;
  roomJoinedForSocket = null;
  joinRoom(desiredRoomId);
}

function waitUntilConnected(existing: Socket): Promise<Socket> {
  if (existing.connected) {
    rejoinDesiredRoom();
    return Promise.resolve(existing);
  }
  return new Promise<Socket>((resolve, reject) => {
    const timeout = setTimeout(() => {
      existing.off('connect', onConnect);
      connectPromise = null;
      reject(new Error('Socket connect timeout'));
    }, 10000);
    const onConnect = () => {
      clearTimeout(timeout);
      connectPromise = null;
      rejoinDesiredRoom();
      resolve(existing);
    };
    existing.once('connect', onConnect);
    existing.connect();
  });
}

export async function connectSocket(): Promise<Socket> {
  if (socket?.connected) {
    return socket;
  }
  if (connectPromise) return connectPromise;

  const token = await getToken();
  if (!token) {
    throw new Error('Not logged in');
  }

  // Reuse the existing client across background/lock/network flaps so
  // React listeners stay attached. Recreate only when there is no client.
  if (socket) {
    connectPromise = waitUntilConnected(socket);
    return connectPromise;
  }

  await resolveApiBaseUrl();
  const wsUrl = getWsUrl();

  socket = io(wsUrl, {
    transports: ['websocket', 'polling'],
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });
  bindRegisteredListeners(socket);

  connectPromise = connectWithRetry(wsUrl, token, 0);
  return connectPromise;
}

function connectWithRetry(wsUrl: string, token: string, attempt: number): Promise<Socket> {
  return new Promise<Socket>((resolve, reject) => {
    const timeout = setTimeout(() => {
      connectPromise = null;
      reject(new Error('Socket connect timeout'));
    }, 10000);

    const onConnect = () => {
      clearTimeout(timeout);
      connectPromise = null;
      rejoinDesiredRoom();
      resolve(socket!);
    };

    const onError = async (err: Error) => {
      clearTimeout(timeout);
      socket?.off('connect', onConnect);
      socket?.off('connect_error', onError);

      if (attempt === 0) {
        resetApiBaseUrl();
        try {
          await resolveApiBaseUrl();
          const nextUrl = getWsUrl();
          if (nextUrl !== wsUrl) {
            socket?.removeAllListeners();
            socket?.disconnect();
            socket = io(nextUrl, {
              transports: ['websocket', 'polling'],
              auth: { token },
              autoConnect: true,
              reconnection: true,
              reconnectionAttempts: Infinity,
              reconnectionDelay: 1000,
              reconnectionDelayMax: 8000,
            });
            bindRegisteredListeners(socket);
            connectPromise = connectWithRetry(nextUrl, token, 1);
            connectPromise.then(resolve).catch(reject);
            return;
          }
        } catch {
          // fall through
        }
      }

      connectPromise = null;
      reject(err);
    };

    socket!.once('connect', onConnect);
    socket!.once('connect_error', onError);
  });
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  connectPromise = null;
  registeredListeners.length = 0;
  desiredRoomId = null;
  roomJoinedForSocket = null;
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}

export function onSocket(event: string, cb: EventCallback): void {
  registeredListeners.push({ event, cb });
  socket?.on(event, cb);
}

export function offSocket(event: string, cb?: EventCallback): void {
  if (cb) {
    const idx = registeredListeners.findIndex((l) => l.event === event && l.cb === cb);
    if (idx >= 0) registeredListeners.splice(idx, 1);
    socket?.off(event, cb);
    return;
  }
  for (let i = registeredListeners.length - 1; i >= 0; i--) {
    if (registeredListeners[i].event === event) registeredListeners.splice(i, 1);
  }
  socket?.off(event);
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
  desiredRoomId = roomId;
  if (socket?.connected && roomJoinedForSocket === socket) return;
  if (emitSocket('join_room', { roomId })) {
    roomJoinedForSocket = socket;
  }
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

export function markMessagesSeen(roomId: string, messageIds: string[]): void {
  if (!roomId || messageIds.length === 0) return;
  emitSocket('messages_seen', { roomId, messageIds });
}

export function sendDecision(roomId: string, decision: 'agree' | 'skip'): void {
  if (!roomId) return;
  emitSocket('decision', { roomId, decision });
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
