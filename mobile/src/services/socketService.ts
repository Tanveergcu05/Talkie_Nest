import { io, Socket } from 'socket.io-client';
import { getWsUrl, resolveApiBaseUrl } from '../config';
import { getToken } from './apiClient';
import { MatchResult } from './matchApi';
import { ChatMessage } from '../types';

type EventCallback = (...args: unknown[]) => void;

let socket: Socket | null = null;
let connectPromise: Promise<Socket> | null = null;

export async function connectSocket(): Promise<Socket> {
  if (socket?.connected) return socket;
  if (connectPromise) return connectPromise;

  const token = await getToken();
  if (!token) {
    throw new Error('Not logged in');
  }

  await resolveApiBaseUrl();
  const wsUrl = getWsUrl();

  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }

  socket = io(wsUrl, {
    transports: ['websocket', 'polling'],
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 3,
  });

  connectPromise = new Promise<Socket>((resolve, reject) => {
    const timeout = setTimeout(() => {
      connectPromise = null;
      reject(new Error('Socket connect timeout'));
    }, 8000);

    socket!.once('connect', () => {
      clearTimeout(timeout);
      connectPromise = null;
      resolve(socket!);
    });

    socket!.once('connect_error', (err) => {
      clearTimeout(timeout);
      connectPromise = null;
      reject(err);
    });
  });

  return connectPromise;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket(): void {
  connectPromise = null;
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}

export function onSocket(event: string, cb: EventCallback): void {
  socket?.on(event, cb);
}

export function offSocket(event: string, cb?: EventCallback): void {
  if (cb) socket?.off(event, cb);
  else socket?.off(event);
}

export function emitSocket(event: string, data?: unknown): void {
  if (!socket?.connected) return;
  socket.emit(event, data);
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

export function sendSocketMessage(roomId: string, text: string, type?: string): void {
  if (!roomId) return;
  emitSocket('send_message', { roomId, text, type });
}

export function sendDecision(roomId: string, decision: 'agree' | 'skip'): void {
  if (!roomId) return;
  emitSocket('decision', { roomId, decision });
}

export function sendGift(roomId: string, amount: number): void {
  if (!roomId) return;
  emitSocket('send_gift', { roomId, amount });
}

export function deleteSocketMessage(messageId: string, scope: 'me' | 'everyone'): void {
  emitSocket('delete_message', { messageId, scope });
}

export function reportUser(reportedUserId: string, chatId: string, reason?: string): Promise<void> {
  return import('./apiClient').then(({ apiFetch }) =>
    apiFetch('/api/chat/report', {
      method: 'POST',
      body: JSON.stringify({ reportedUserId, chatId, reason }),
    }),
  );
}

export type { MatchResult, ChatMessage };
