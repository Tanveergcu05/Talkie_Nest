import type { Server } from 'socket.io';
import { EXPIRY_GRACE_SECONDS } from '../constants/chat.js';
import { logger } from '../logging/logger.js';
import * as chatService from '../services/chatService.js';

/**
 * Countdown of timed chats. The database holds the end time, so any server can pick a chat up
 * again after a restart. Each server ticks only its own connections; whichever one deletes the
 * expired chat tells everybody.
 */
const timers = new Map<string, { expiresAt: number; interval: ReturnType<typeof setInterval> }>();

type TimedChat = { room_id: string; is_locked: boolean; expires_at: string | Date | null };
type WipedHandler = (userIds: string[]) => Promise<void>;
let onWiped: WipedHandler = async () => {};

export function setWipedHandler(handler: WipedHandler): void {
  onWiped = handler;
}

export const secondsUntil = (expiresAt: number) => Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));

export function clearRoomTimer(roomId: string): void {
  const timer = timers.get(roomId);
  if (timer) clearInterval(timer.interval);
  timers.delete(roomId);
}

export function clearAllRoomTimers(): void {
  for (const roomId of [...timers.keys()]) clearRoomTimer(roomId);
}

/** Start or re-sync the countdown. Returns the seconds left, or null when the chat has no timer. */
export function ensureRoomTimer(io: Server, chat: TimedChat): number | null {
  const roomId = chat.room_id;
  if (chat.is_locked || !chat.expires_at) {
    clearRoomTimer(roomId);
    return null;
  }
  const expiresAt = new Date(chat.expires_at).getTime();
  const running = timers.get(roomId);
  if (running) {
    running.expiresAt = expiresAt;
  } else {
    const interval = setInterval(() => tick(io, roomId), 1000);
    interval.unref();
    timers.set(roomId, { expiresAt, interval });
  }
  return secondsUntil(expiresAt);
}

function tick(io: Server, roomId: string): void {
  const timer = timers.get(roomId);
  if (!timer) return;
  if (Date.now() < timer.expiresAt + EXPIRY_GRACE_SECONDS * 1000) {
    io.local.to(roomId).emit('timer_tick', { roomId, secondsLeft: secondsUntil(timer.expiresAt) });
    return;
  }
  clearRoomTimer(roomId);
  void expireRoom(io, roomId).catch((err) => {
    // The periodic sweep picks this chat up again.
    logger.error({ err, roomId }, 'Could not end an expired chat');
  });
}

async function expireRoom(io: Server, roomId: string): Promise<void> {
  const wiped = await chatService.wipeExpiredChat(roomId, EXPIRY_GRACE_SECONDS);
  if (wiped) {
    io.to(roomId).emit('session_wiped', { roomId, reason: 'timeout' });
    io.in(roomId).socketsLeave(roomId);
    await onWiped([wiped.user_a_id, wiped.user_b_id].filter((id): id is string => !!id));
    return;
  }
  // Extended or locked on another server in the meantime.
  const chat = await chatService.getChatByRoom(roomId);
  if (chat) ensureRoomTimer(io, chat);
}

/** Pick up timed chats from before a restart, and new end times set by another server. */
export async function resumeRoomTimers(io: Server): Promise<void> {
  for (const chat of await chatService.getTimedChats()) {
    ensureRoomTimer(io, chat);
  }
}
