import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import * as matchService from './matchService.js';
import { getIo } from '../sockets/io.js';

export const ACCOUNT_RESTRICTED_MESSAGE =
  'Your account has been restricted due to reports from other users. Contact support if you think this is a mistake.';

export async function isUserFlagged(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.isFlagged(userId);
  const result = await query<{ is_flagged: boolean }>(
    'SELECT is_flagged FROM users WHERE id = $1',
    [userId],
  );
  return result.rows[0]?.is_flagged ?? false;
}

export async function kickRestrictedUser(userId: string): Promise<void> {
  const socketId = await matchService.getSocketId(userId);
  const io = getIo();
  if (socketId && io) {
    io.to(socketId).emit('account_restricted', { message: ACCOUNT_RESTRICTED_MESSAGE });
    io.sockets.sockets.get(socketId)?.disconnect(true);
  }
  await matchService.setUserOffline(userId);
  await matchService.leaveQueue(userId);
}
