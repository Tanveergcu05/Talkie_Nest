import { query } from '../db/pool.js';
import { KEYS, getRedis } from '../redis/client.js';
import { verifyPassword } from '../utils/password.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import * as matchService from './matchService.js';
import { getIo } from '../sockets/io.js';
import { userRoom } from './presenceService.js';

/**
 * Account deletion data policy (Play Store / GDPR aligned):
 *
 * - User row: permanently deleted (PII removed).
 * - Chats where user is user_a: CASCADE deletes chat + messages.
 * - Chats where user is user_b: user_b_id SET NULL (partner keeps chat shell).
 * - Messages sent by user: body scrubbed, sender_id SET NULL before delete.
 * - Reports involving user: reporter/reported FK SET NULL on delete.
 * - Coins, blocks, cooldowns, purchase receipts: CASCADE deleted.
 * - Verification images, push token, password hash: removed with user row.
 * - Redis/socket: sessions cleared; active rooms invalidated.
 */
export const DELETED_MESSAGE_PLACEHOLDER = '[Message removed]';

export async function disconnectUserSessions(userId: string): Promise<void> {
  const io = getIo();
  if (io) {
    // Every phone and tab of this user, on every server instance.
    io.to(userRoom(userId)).emit('account_deleted', { message: 'Your account has been deleted.' });
    io.in(userRoom(userId)).disconnectSockets(true);
  }
  await matchService.setUserOffline(userId);
}

async function verifyUserPassword(userId: string, password: string): Promise<void> {
  if (!password) throw new Error('Password is required to delete your account');

  if (useMemoryStore) {
    const user = memoryStore.getUser(userId);
    if (!user) throw new Error('User not found');
    if (!user.password_hash || !verifyPassword(password, user.password_hash)) {
      throw new Error('Invalid password');
    }
    return;
  }

  const result = await query<{ password_hash: string | null }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [userId],
  );
  const row = result.rows[0];
  if (!row) throw new Error('User not found');
  if (!row.password_hash || !verifyPassword(password, row.password_hash)) {
    throw new Error('Invalid password');
  }
}

async function anonymizeUserContent(userId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.anonymizeUserContent(userId);
    return;
  }

  await query(
    `UPDATE messages
     SET body = $2, content_type = 'text', is_deleted = true, sender_id = NULL
     WHERE sender_id = $1`,
    [userId, DELETED_MESSAGE_PLACEHOLDER],
  );
}

async function clearUserRedisRooms(userId: string): Promise<void> {
  if (useMemoryStore) return;

  const result = await query<{ room_id: string }>(
    `SELECT room_id FROM chats WHERE user_a_id = $1 OR user_b_id = $1`,
    [userId],
  );
  const redis = getRedis();
  for (const row of result.rows) {
    await redis.del(KEYS.room(row.room_id));
  }
}

async function deleteUserRow(userId: string): Promise<void> {
  if (useMemoryStore) {
    memoryStore.deleteUser(userId);
    return;
  }

  const result = await query('DELETE FROM users WHERE id = $1', [userId]);
  if (result.rowCount === 0) throw new Error('User not found');
}

export async function deleteUserAccount(
  userId: string,
  password: string,
  confirmation?: string,
): Promise<void> {
  if (confirmation !== 'DELETE') {
    throw new Error('Type DELETE to confirm account deletion');
  }

  await verifyUserPassword(userId, password);
  await disconnectUserSessions(userId);
  await anonymizeUserContent(userId);
  await clearUserRedisRooms(userId);
  await deleteUserRow(userId);
}
