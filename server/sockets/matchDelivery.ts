import type { Server } from 'socket.io';
import { logger } from '../logging/logger.js';
import * as chatService from '../services/chatService.js';
import * as matchService from '../services/matchService.js';
import { ensureRoomTimer } from './roomTimers.js';

/** Put every connection of one user into their matched room and tell them about it. */
async function deliverTo(
  io: Server,
  userId: string,
  result: matchService.MatchResult,
  notify = true,
): Promise<void> {
  // Never let anyone into a room they are not part of, whatever the matcher returned.
  const chat = await chatService.getChatByRoom(result.roomId);
  if (!chat || !chatService.isChatParticipant(chat, userId)) {
    logger.error({ userId, roomId: result.roomId }, 'Match result does not belong to this user');
    return;
  }
  const room = matchService.userRoom(userId);
  io.in(room).socketsJoin(result.roomId);
  if (notify) io.to(room).emit('match_found', result);
  ensureRoomTimer(io, chat);
}

/** Deliver a new match to the person who asked for it and to the person they were matched with. */
export async function deliverMatch(
  io: Server,
  callerId: string,
  result: matchService.MatchResult,
  { notifyCaller = true } = {},
): Promise<void> {
  await deliverTo(io, callerId, result, notifyCaller);
  if (result.mode !== 'p2p') return;

  // A peer who is offline for a moment keeps the stored result and gets it on the next join.
  const peerId = result.peer.id;
  if (!(await matchService.isUserConnected(peerId))) return;
  const forPeer = await matchService.getMatchResult(peerId);
  if (forPeer) await deliverTo(io, peerId, forPeer);
}
