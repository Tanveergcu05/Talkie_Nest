import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import * as matchService from './matchService.js';
import { getIo } from '../sockets/io.js';
import { sendPushToUser } from './pushService.js';

/** Unique reporters in a rolling window before auto-restriction. */
export const REPORT_AUTO_FLAG_THRESHOLD = 5;
export const REPORT_BAN_DURATION_HOURS = 24;

export const ACCOUNT_RESTRICTED_REPORTS_MESSAGE =
  'You have been blocked for 24 hours due to reports.';

export const ACCOUNT_RESTRICTED_ADMIN_MESSAGE =
  'Your account has been restricted by an administrator.';

/** Default/legacy message used by middleware and tests (report-oriented). */
export const ACCOUNT_RESTRICTED_MESSAGE = ACCOUNT_RESTRICTED_REPORTS_MESSAGE;

export type RestrictionSource = 'reports' | 'admin';

function untilIso(durationHours: number): string {
  return new Date(Date.now() + durationHours * 60 * 60 * 1000).toISOString();
}

export function messageForRestriction(
  source: RestrictionSource,
  hasTimedBan: boolean,
): string {
  if (source === 'reports' || hasTimedBan) return ACCOUNT_RESTRICTED_REPORTS_MESSAGE;
  return ACCOUNT_RESTRICTED_ADMIN_MESSAGE;
}

async function clearFlagDb(userId: string): Promise<void> {
  await query(
    'UPDATE users SET is_flagged = false, flagged_until = NULL WHERE id = $1',
    [userId],
  );
}

/**
 * Returns true when the user is currently restricted.
 * Auto-clears expired timed bans (`flagged_until` in the past).
 */
export type AccountGate = 'missing' | 'flagged' | 'ok';

/**
 * Single lookup used by HTTP/socket auth: deleted users must not keep working JWTs.
 */
export async function getAccountGate(userId: string): Promise<AccountGate> {
  if (useMemoryStore) {
    if (!memoryStore.getUser(userId)) return 'missing';
    return memoryStore.isFlagged(userId) ? 'flagged' : 'ok';
  }

  const result = await query<{ is_flagged: boolean; flagged_until: string | null }>(
    'SELECT is_flagged, flagged_until FROM users WHERE id = $1',
    [userId],
  );
  const row = result.rows[0];
  if (!row) return 'missing';
  if (!row.is_flagged) return 'ok';

  if (row.flagged_until) {
    const until = new Date(row.flagged_until).getTime();
    if (Number.isFinite(until) && until <= Date.now()) {
      await clearFlagDb(userId);
      return 'ok';
    }
  }
  return 'flagged';
}

export async function isUserFlagged(userId: string): Promise<boolean> {
  return (await getAccountGate(userId)) === 'flagged';
}

export async function getRestrictionMessage(userId: string): Promise<string> {
  if (useMemoryStore) {
    const until = memoryStore.getFlaggedUntil(userId);
    return messageForRestriction(until ? 'reports' : 'admin', !!until);
  }
  const result = await query<{ flagged_until: string | null }>(
    'SELECT flagged_until FROM users WHERE id = $1',
    [userId],
  );
  const until = result.rows[0]?.flagged_until ?? null;
  return messageForRestriction(until ? 'reports' : 'admin', !!until);
}

async function notifyRestriction(userId: string, message: string): Promise<void> {
  const socketId = await matchService.getSocketId(userId);
  const io = getIo();
  if (socketId && io) {
    io.to(socketId).emit('account_restricted', { message });
    io.sockets.sockets.get(socketId)?.disconnect(true);
  }
  await matchService.setUserOffline(userId);
  await matchService.leaveQueue(userId);

  void sendPushToUser(userId, {
    title: 'Account restricted',
    body: message,
    data: { type: 'account_restricted', message },
  });
}

/**
 * Flag a user (optionally for a timed duration) and notify them.
 */
export async function restrictUser(
  userId: string,
  options: {
    durationHours?: number | null;
    source: RestrictionSource;
  },
): Promise<boolean> {
  const durationHours = options.durationHours ?? null;
  const until = durationHours != null && durationHours > 0 ? untilIso(durationHours) : null;
  const message = messageForRestriction(options.source, until != null);

  if (useMemoryStore) {
    const ok = memoryStore.setFlagged(userId, true, until);
    if (!ok) return false;
    await notifyRestriction(userId, message);
    return true;
  }

  const result = await query<{ id: string }>(
    `UPDATE users
     SET is_flagged = true,
         flagged_until = $2
     WHERE id = $1
     RETURNING id`,
    [userId, until],
  );
  if (result.rows.length === 0) return false;
  await notifyRestriction(userId, message);
  return true;
}

export async function clearRestriction(userId: string): Promise<boolean> {
  if (useMemoryStore) {
    return memoryStore.setFlagged(userId, false, null);
  }
  const result = await query<{ id: string }>(
    `UPDATE users SET is_flagged = false, flagged_until = NULL WHERE id = $1 RETURNING id`,
    [userId],
  );
  return result.rows.length > 0;
}

/** Prefer restrictUser — kept for call sites that only need disconnect. */
export async function kickRestrictedUser(
  userId: string,
  message: string = ACCOUNT_RESTRICTED_MESSAGE,
): Promise<void> {
  await notifyRestriction(userId, message);
}
