import { openText } from '../utils/messageCipher.js';
import { randomUUID } from 'crypto';
import { query, withTransaction } from '../db/pool.js';
import { applyCoinChange } from './coinService.js';
import { open } from '../utils/secretBox.js';
import type { ReportEvidence } from './chatService.js';
import { getVerificationPictures } from './verificationService.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import * as matchService from './matchService.js';
import { sendPushToUser } from './pushService.js';
import { restrictUser } from './accountService.js';

export interface AdminDailyStats {
  /** YYYY-MM-DD in the time zone of the admin. */
  day: string;
  signups: number;
  purchasedCoins: number;
}

export interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  activeChats: number;
  flaggedUsers: number;
  /** Reports that nobody has reviewed yet. */
  openReports: number;
  /** Open reports about children. These come first. */
  openChildSafetyReports: number;
  totalReports: number;
  totalMessages: number;
  /** Docs submitted, awaiting admin approve/reject (not yet verified badge). */
  pendingVerifications: number;
  /** The last STATS_DAYS days, oldest first, today last. */
  daily: AdminDailyStats[];
}

export interface AdminUser {
  id: string;
  userId: string;
  displayName: string;
  gender: string | null;
  age: number | null;
  /** Live wallet balance (purchases + gifts + rewards − spends). */
  coinsBalance: number;
  /** Sum of Play/App Store purchase credits only — primary admin coin amount. */
  purchasedCoinsTotal: number;
  isFlagged: boolean;
  flaggedUntil?: string | null;
  isVerified: boolean;
  verificationStatus?: string | null;
  online: boolean;
  createdAt: string | null;
  hasPurchasedCoins?: boolean;
  verificationPhone?: string | null;
  avatarUri?: string | null;
  /** Reports about this user that nobody has reviewed yet. */
  openReports: number;
}

export interface AdminRewardClaimSummary {
  dailyRewardClaims: number;
  welcomeBonusClaims: number;
}

export interface AdminUserCoinOverview {
  coinsBalance: number;
  purchasedCoinsTotal: number;
  hasPurchasedCoins: boolean;
  purchases: AdminTransaction[];
  /** Everything that changed the balance, newest first. */
  history: AdminTransaction[];
  rewardClaims: AdminRewardClaimSummary;
}

export interface AdminReport {
  id: string;
  /** Null when the server filed the report itself, or the account is gone. */
  reporterId: string | null;
  reporterDisplayId: string | null;
  reporterName: string | null;
  reportedUserId: string | null;
  reportedDisplayId: string | null;
  reportedName: string | null;
  /** The reported user is banned right now. */
  reportedBanned: boolean;
  chatId: string | null;
  reason: string | null;
  createdAt: string;
  /** Null while the report is open. */
  resolution: ReportResolution | null;
  resolvedAt: string | null;
}

export type ReportResolution = 'dismissed' | 'banned';

export interface AdminUserChat {
  id: string;
  roomId: string;
  mode: string;
  isLocked: boolean;
  peerId: string | null;
  peerDisplayId: string | null;
  peerDisplayName: string | null;
  messageCount: number;
  lastMessageAt: string | null;
  createdAt: string | null;
}

export interface AdminChatMessage {
  id: string;
  senderId: string | null;
  senderDisplayId: string | null;
  senderDisplayName: string | null;
  body: string;
  contentType: string;
  createdAt: string;
}

export interface AdminTransaction {
  id: string;
  userId: string;
  displayId: string | null;
  displayName?: string | null;
  amount: number;
  type: string;
  description: string;
  createdAt: string;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  targetId: string;
  targetLabel: string | null;
  details: string | null;
  createdAt: string;
}

export type UserSort = 'newest' | 'oldest' | 'balance' | 'purchased';

export interface UserListFilters {
  search?: string;
  flagged?: boolean;
  verified?: boolean;
  online?: boolean;
  /** Has at least one open report. */
  reported?: boolean;
  sort?: UserSort;
  limit?: number;
  offset?: number;
}

const auditLog: AdminAuditEntry[] = [];

async function persistAuditEntry(entry: AdminAuditEntry): Promise<void> {
  if (useMemoryStore) return;
  await query(
    `INSERT INTO admin_audit_log (id, action, target_id, target_label, details, created_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [entry.id, entry.action, entry.targetId, entry.targetLabel, entry.details, entry.createdAt],
  );
}

export function logAdminAction(
  action: string,
  targetId: string,
  targetLabel: string | null,
  details?: string,
): void {
  const entry: AdminAuditEntry = {
    id: randomUUID(),
    action,
    targetId,
    targetLabel,
    details: details ?? null,
    createdAt: new Date().toISOString(),
  };
  auditLog.unshift(entry);
  if (auditLog.length > 500) auditLog.pop();
  void persistAuditEntry(entry).catch(() => {
    // audit persistence is best-effort — in-memory copy always available
  });
}

export async function getAuditLog(limit = 100): Promise<AdminAuditEntry[]> {
  if (useMemoryStore) return auditLog.slice(0, limit);
  const result = await query<{
    id: string; action: string; target_id: string; target_label: string | null;
    details: string | null; created_at: string;
  }>(
    `SELECT id, action, target_id, target_label, details, created_at
     FROM admin_audit_log ORDER BY created_at DESC LIMIT $1`,
    [limit],
  );
  return result.rows.map((r) => ({
    id: r.id,
    action: r.action,
    targetId: r.target_id,
    targetLabel: r.target_label,
    details: r.details,
    createdAt: r.created_at,
  }));
}

async function notifyVerificationResult(
  userId: string,
  status: 'approved' | 'rejected',
): Promise<void> {
  const title = status === 'approved' ? 'Verification approved' : 'Verification not approved';
  const body = status === 'approved'
    ? 'Your identity has been verified. Enjoy your verified badge!'
    : 'Your verification was not approved. You may resubmit from your profile.';
  await sendPushToUser(userId, {
    title,
    body,
    data: { type: 'verification_result', status },
  });
}

/** A timed ban that is over still has the flag until the user comes back. */
const BANNED_NOW = '(u.is_flagged AND (u.flagged_until IS NULL OR u.flagged_until > NOW()))';

const PENDING_VERIFICATION = `(u.verification_status = 'pending' OR (
  u.is_verified = false
  AND (u.verification_status IS NULL OR u.verification_status NOT IN ('approved', 'rejected'))
  AND (u.verification_selfie IS NOT NULL OR u.verification_id_card IS NOT NULL)))`;

const STATS_DAYS = 14;

/** Falls back to UTC, because a wrong name would make the whole query fail. */
function safeTimeZone(name: string | undefined): string {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: name || 'UTC' }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

export async function getStats(timeZone?: string): Promise<AdminStats> {
  const tz = safeTimeZone(timeZone);
  if (useMemoryStore) return memoryStore.adminStats(tz, STATS_DAYS);
  const [counts, daily, onlineUsers] = await Promise.all([
    query<Omit<AdminStats, 'onlineUsers' | 'daily'>>(
      `SELECT
         (SELECT COUNT(*)::int FROM users) AS "totalUsers",
         (SELECT COUNT(*)::int FROM users u WHERE ${BANNED_NOW}) AS "flaggedUsers",
         (SELECT COUNT(*)::int FROM users u WHERE ${PENDING_VERIFICATION}) AS "pendingVerifications",
         (SELECT COUNT(*)::int FROM chats WHERE mode = 'p2p') AS "activeChats",
         (SELECT COUNT(*)::int FROM messages) AS "totalMessages",
         (SELECT COUNT(*)::int FROM reports) AS "totalReports",
         (SELECT COUNT(*)::int FROM reports WHERE resolved_at IS NULL) AS "openReports",
         (SELECT COUNT(*)::int FROM reports
          WHERE resolved_at IS NULL AND reason IN ('child_safety', 'underage')) AS "openChildSafetyReports"`,
    ),
    query<AdminDailyStats>(
      `WITH days AS (
         SELECT generate_series(
           date_trunc('day', NOW() AT TIME ZONE $1) - make_interval(days => $2 - 1),
           date_trunc('day', NOW() AT TIME ZONE $1), INTERVAL '1 day') AS day
       )
       SELECT to_char(day, 'YYYY-MM-DD') AS day,
              (SELECT COUNT(*)::int FROM users
               WHERE created_at >= day AT TIME ZONE $1
                 AND created_at < (day + INTERVAL '1 day') AT TIME ZONE $1) AS signups,
              (SELECT COALESCE(SUM(amount), 0)::int FROM coin_transactions
               WHERE type = 'purchase' AND created_at >= day AT TIME ZONE $1
                 AND created_at < (day + INTERVAL '1 day') AT TIME ZONE $1) AS "purchasedCoins"
       FROM days ORDER BY day`,
      [tz, STATS_DAYS],
    ),
    matchService.getOnlineCount(),
  ]);
  return { ...counts.rows[0], onlineUsers, daily: daily.rows };
}

interface AdminUserRow {
  id: string; user_id: string; display_name: string; gender: string | null; age: number | null;
  coins_balance: number; banned_now: boolean; flagged_until: string | null; is_verified: boolean;
  verification_status: string | null; verification_phone: string | null; created_at: string;
  has_purchased_coins: boolean; avatar_uri: string | null; purchased_total: number; open_reports: number;
}

const ADMIN_USER_SELECT = `SELECT u.id, u.user_id, u.display_name, u.gender, u.age, u.coins_balance,
    ${BANNED_NOW} AS banned_now, u.flagged_until, u.is_verified, u.verification_status,
    u.verification_phone, u.created_at, u.has_purchased_coins, u.avatar_uri,
    COALESCE((SELECT SUM(t.amount) FROM coin_transactions t
              WHERE t.user_id = u.id AND t.type = 'purchase'), 0)::int AS purchased_total,
    (SELECT COUNT(*)::int FROM reports r
     WHERE r.reported_user_id = u.id AND r.resolved_at IS NULL) AS open_reports
  FROM users u`;

async function toAdminUsers(rows: AdminUserRow[]): Promise<AdminUser[]> {
  const online = await matchService.getOnlineMap(rows.map((u) => u.id));
  return rows.map((u) => ({
    id: u.id,
    userId: u.user_id,
    displayName: u.display_name,
    gender: u.gender,
    age: u.age,
    coinsBalance: u.coins_balance,
    purchasedCoinsTotal: u.purchased_total,
    isFlagged: u.banned_now,
    flaggedUntil: u.banned_now ? u.flagged_until : null,
    isVerified: u.is_verified,
    verificationStatus: u.verification_status,
    hasPurchasedCoins: u.has_purchased_coins,
    verificationPhone: u.verification_phone,
    avatarUri: u.avatar_uri,
    openReports: u.open_reports,
    online: online[u.id] ?? false,
    createdAt: u.created_at,
  }));
}

function filterUsers(users: AdminUser[], filters: UserListFilters): AdminUser[] {
  const q = filters.search?.trim().replace(/^@/, '').toLowerCase();
  const same = (wanted: boolean | undefined, actual: boolean) => wanted === undefined || wanted === actual;
  const list = users.filter((u) => (
    (!q || [u.displayName, u.userId, u.id, u.verificationPhone ?? ''].some((v) => v.toLowerCase().includes(q)))
    && same(filters.flagged, u.isFlagged)
    && same(filters.verified, u.isVerified)
    && same(filters.online, u.online)
    && same(filters.reported, u.openReports > 0)
  ));
  const age = (u: AdminUser) => u.createdAt ?? '';
  const order: Record<UserSort, (a: AdminUser, b: AdminUser) => number> = {
    newest: (a, b) => age(b).localeCompare(age(a)),
    oldest: (a, b) => age(a).localeCompare(age(b)),
    balance: (a, b) => b.coinsBalance - a.coinsBalance,
    purchased: (a, b) => b.purchasedCoinsTotal - a.purchasedCoinsTotal,
  };
  return list.sort(order[filters.sort ?? 'newest']);
}

const USER_ORDER: Record<UserSort, string> = {
  newest: 'created_at DESC, id',
  oldest: 'created_at ASC, id',
  balance: 'coins_balance DESC, id',
  purchased: 'purchased_total DESC, id',
};

export async function listUsers(filters: UserListFilters = {}): Promise<{ users: AdminUser[]; total: number }> {
  const limit = filters.limit ?? 100;
  const offset = filters.offset ?? 0;
  if (useMemoryStore) {
    const all = filterUsers(memoryStore.adminListUsers(), filters);
    return { users: all.slice(offset, offset + limit), total: all.length };
  }
  const conditions: string[] = [];
  const vals: unknown[] = [];
  const param = (value: unknown) => `$${vals.push(value)}`;
  // People copy the "@" that the app shows. % and _ are ordinary characters here.
  const q = filters.search?.trim().replace(/^@/, '');
  if (q) {
    const p = param(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
    conditions.push(`(u.display_name ILIKE ${p} OR u.user_id ILIKE ${p} OR u.id::text ILIKE ${p} OR u.verification_phone ILIKE ${p})`);
  }
  if (filters.flagged !== undefined) conditions.push(`${BANNED_NOW} = ${param(filters.flagged)}`);
  if (filters.verified !== undefined) conditions.push(`u.is_verified = ${param(filters.verified)}`);
  if (filters.online !== undefined) {
    conditions.push(`(u.id = ANY(${param(await matchService.getOnlineUserIds())}::uuid[])) = ${param(filters.online)}`);
  }
  if (filters.reported !== undefined) {
    conditions.push(`EXISTS (SELECT 1 FROM reports r
      WHERE r.reported_user_id = u.id AND r.resolved_at IS NULL) = ${param(filters.reported)}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM users u ${where}`, vals);
  const page = `LIMIT ${param(limit)} OFFSET ${param(offset)}`;
  const result = await query<AdminUserRow>(
    `${ADMIN_USER_SELECT} ${where} ORDER BY ${USER_ORDER[filters.sort ?? 'newest']} ${page}`,
    vals,
  );
  return { users: await toAdminUsers(result.rows), total: count.rows[0]?.n ?? 0 };
}

export async function getUser(userId: string): Promise<AdminUser | null> {
  if (useMemoryStore) return memoryStore.adminGetUser(userId);
  const result = await query<AdminUserRow>(`${ADMIN_USER_SELECT} WHERE u.id = $1`, [userId]);
  return (await toAdminUsers(result.rows))[0] ?? null;
}

export interface ReportListFilters {
  open?: boolean;
  /** Only reports about this user. */
  userId?: string;
}

/** Open reports about children first, then the newest. */
export async function listReports(filters: ReportListFilters = {}): Promise<AdminReport[]> {
  if (useMemoryStore) {
    return memoryStore.adminListReports().filter((r) => (
      (filters.open === undefined || filters.open === !r.resolvedAt)
      && (!filters.userId || r.reportedUserId === filters.userId)
    ));
  }
  const result = await query<AdminReport>(
    `SELECT r.id, r.reason, r.chat_id AS "chatId", r.created_at AS "createdAt",
            r.resolution, r.resolved_at AS "resolvedAt",
            r.reporter_id AS "reporterId", ru.user_id AS "reporterDisplayId", ru.display_name AS "reporterName",
            r.reported_user_id AS "reportedUserId", u.user_id AS "reportedDisplayId", u.display_name AS "reportedName",
            COALESCE(${BANNED_NOW}, false) AS "reportedBanned"
     FROM reports r
     LEFT JOIN users ru ON ru.id = r.reporter_id
     LEFT JOIN users u ON u.id = r.reported_user_id
     WHERE ($1::boolean IS NULL OR (r.resolved_at IS NULL) = $1)
       AND ($2::uuid IS NULL OR r.reported_user_id = $2)
     ORDER BY (r.resolved_at IS NULL AND COALESCE(r.reason, '') IN ('child_safety', 'underage')) DESC, r.created_at DESC
     LIMIT 500`,
    [filters.open ?? null, filters.userId ?? null],
  );
  return result.rows;
}

/** What the server kept of the chat when the report was made. Null: nothing was kept. */
export async function getReportEvidence(reportId: string): Promise<ReportEvidence[] | null> {
  if (useMemoryStore) return null;
  const result = await query<{ evidence: string | null; reported_user_id: string | null; user_id: string | null }>(
    `SELECT r.evidence, r.reported_user_id, u.user_id
     FROM reports r LEFT JOIN users u ON u.id = r.reported_user_id WHERE r.id = $1`,
    [reportId],
  );
  const row = result.rows[0];
  const json = row?.evidence && row.reported_user_id ? open(row.evidence, row.reported_user_id) : null;
  if (!json) return null;
  logAdminAction('view_report_evidence', row.reported_user_id!, row.user_id);
  return JSON.parse(json) as ReportEvidence[];
}

/** Takes down a profile photo that breaks the rules. */
export async function removeProfilePhoto(userId: string): Promise<boolean> {
  if (useMemoryStore) {
    if (!memoryStore.getUser(userId)) return false;
    memoryStore.updateUserProfile(userId, { avatarUri: null });
  } else {
    const result = await query('UPDATE users SET avatar_uri = NULL WHERE id = $1 RETURNING id', [userId]);
    if (!result.rows[0]) return false;
  }
  logAdminAction('remove_photo', userId, (await getUser(userId))?.userId ?? null);
  return true;
}

async function findReportedUser(reportId: string): Promise<string | null> {
  const result = await query<{ user_id: string }>(
    'SELECT u.user_id FROM reports r JOIN users u ON u.id = r.reported_user_id WHERE r.id = $1',
    [reportId],
  );
  return result.rows[0]?.user_id ?? null;
}

/** The report stays on record, but no longer counts towards the automatic ban. */
export async function dismissReport(reportId: string): Promise<boolean> {
  if (useMemoryStore) {
    if (!memoryStore.adminResolveReport(reportId, 'dismissed')) return false;
    logAdminAction('dismiss_report', reportId, null);
    return true;
  }
  const result = await query(
    `UPDATE reports SET resolution = 'dismissed', resolved_at = NOW() WHERE id = $1 RETURNING id`,
    [reportId],
  );
  if (!result.rows.length) return false;
  logAdminAction('dismiss_report', reportId, await findReportedUser(reportId));
  return true;
}

export async function reopenReport(reportId: string): Promise<boolean> {
  if (useMemoryStore) {
    if (!memoryStore.adminResolveReport(reportId, null)) return false;
    logAdminAction('reopen_report', reportId, null);
    return true;
  }
  const result = await query(
    'UPDATE reports SET resolution = NULL, resolved_at = NULL WHERE id = $1 RETURNING id',
    [reportId],
  );
  if (!result.rows.length) return false;
  logAdminAction('reopen_report', reportId, await findReportedUser(reportId));
  return true;
}

/** List chats for a user (for admin report review). */
export async function listUserChats(userId: string): Promise<AdminUserChat[]> {
  if (useMemoryStore) return memoryStore.adminListUserChats(userId);

  const result = await query<{
    id: string; room_id: string; mode: string; is_locked: boolean;
    peer_id: string | null; peer_display_id: string | null; peer_display_name: string | null;
    message_count: number; last_message_at: string | null; created_at: string | null;
  }>(
    `SELECT c.id, c.room_id, c.mode, c.is_locked, c.created_at,
            CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END AS peer_id,
            p.user_id AS peer_display_id,
            COALESCE(p.display_name, CASE WHEN c.mode = 'ai_test' THEN 'AI Test' ELSE NULL END) AS peer_display_name,
            (SELECT COUNT(*)::int FROM messages m WHERE m.chat_id = c.id AND m.is_deleted = false) AS message_count,
            (SELECT MAX(m.created_at) FROM messages m WHERE m.chat_id = c.id AND m.is_deleted = false) AS last_message_at
     FROM chats c
     LEFT JOIN users p ON p.id = CASE WHEN c.user_a_id = $1 THEN c.user_b_id ELSE c.user_a_id END
     WHERE c.user_a_id = $1 OR c.user_b_id = $1
     ORDER BY last_message_at DESC NULLS LAST
     LIMIT 100`,
    [userId],
  );

  return result.rows.map((c) => ({
    id: c.id,
    roomId: c.room_id,
    mode: c.mode,
    isLocked: c.is_locked,
    peerId: c.peer_id,
    peerDisplayId: c.peer_display_id,
    peerDisplayName: c.peer_display_name,
    messageCount: c.message_count,
    lastMessageAt: c.last_message_at,
    createdAt: c.created_at,
  }));
}

/** Read messages for one chat (admin review — button click only). */
export async function getChatMessages(chatId: string): Promise<{ chatId: string; messages: AdminChatMessage[] } | null> {
  if (useMemoryStore) return memoryStore.adminGetChatMessages(chatId);

  const chat = await query<{ people: string | null }>(
    `SELECT concat_ws(' + ', a.user_id, b.user_id) AS people
     FROM chats c LEFT JOIN users a ON a.id = c.user_a_id LEFT JOIN users b ON b.id = c.user_b_id
     WHERE c.id = $1`,
    [chatId],
  );
  if (!chat.rows[0]) return null;
  // Private messages: every look at them is on record.
  logAdminAction('view_chat', chatId, chat.rows[0].people);

  const result = await query<{
    id: string; sender_id: string | null; body: string | null; content_type: string;
    is_view_once: boolean; created_at: string;
    sender_display_id: string | null; sender_display_name: string | null;
  }>(
    `SELECT m.id, m.sender_id, m.body, m.content_type, m.is_view_once, m.created_at,
            u.user_id AS sender_display_id, u.display_name AS sender_display_name
     FROM messages m
     LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.chat_id = $1 AND m.is_deleted = false
     ORDER BY m.created_at DESC
     LIMIT 500`,
    [chatId],
  );

  return {
    chatId,
    messages: result.rows.reverse().map((m) => ({
      id: m.id,
      senderId: m.sender_id,
      senderDisplayId: m.sender_display_id,
      senderDisplayName: m.sender_display_name,
      body: m.is_view_once ? '[view once]' : openText(m.body, chatId),
      contentType: m.content_type,
      createdAt: m.created_at,
    })),
  };
}

/** Admin purchase history — Play/App Store purchase credits only. */
export async function listTransactions(limit = 200): Promise<AdminTransaction[]> {
  if (useMemoryStore) return memoryStore.adminListTransactions(limit);
  const result = await query<{
    id: string; user_id: string; amount: number; type: string;
    description: string; created_at: string; display_id: string | null; display_name: string | null;
  }>(
    `SELECT t.id, t.user_id, t.amount, t.type, t.description, t.created_at,
            u.user_id AS display_id, u.display_name
     FROM coin_transactions t LEFT JOIN users u ON u.id = t.user_id
     WHERE t.type = 'purchase'
     ORDER BY t.created_at DESC LIMIT $1`,
    [limit],
  );
  return result.rows.map((t) => ({
    id: t.id,
    userId: t.user_id,
    displayId: t.display_id,
    displayName: t.display_name,
    amount: t.amount,
    type: t.type,
    description: t.description,
    createdAt: t.created_at,
  }));
}

export async function getUserCoinOverview(userId: string): Promise<AdminUserCoinOverview | null> {
  if (useMemoryStore) return memoryStore.adminGetUserCoinOverview(userId);

  const user = await getUser(userId);
  if (!user) return null;

  const ledger = (onlyPurchases: boolean) => query<AdminTransaction>(
    `SELECT id, user_id AS "userId", $3::text AS "displayId", amount, type, description, created_at AS "createdAt"
     FROM coin_transactions
     WHERE user_id = $1 AND (NOT $2 OR type = 'purchase')
     ORDER BY created_at DESC LIMIT 100`,
    [userId, onlyPurchases, user.userId],
  );
  const [purchases, history, claims] = await Promise.all([
    ledger(true),
    ledger(false),
    query<AdminRewardClaimSummary>(
      `SELECT COUNT(*) FILTER (WHERE type = 'bonus' AND description LIKE 'Daily reward%')::int AS "dailyRewardClaims",
              COUNT(*) FILTER (WHERE type = 'welcome')::int AS "welcomeBonusClaims"
       FROM coin_transactions WHERE user_id = $1`,
      [userId],
    ),
  ]);

  return {
    coinsBalance: user.coinsBalance,
    purchasedCoinsTotal: user.purchasedCoinsTotal,
    hasPurchasedCoins: user.hasPurchasedCoins ?? false,
    purchases: purchases.rows,
    history: history.rows,
    rewardClaims: claims.rows[0],
  };
}

/** Longest timed ban. Anything longer is a permanent ban. */
export const MAX_BAN_HOURS = 24 * 365;

/** Without hours the ban has no end. Open reports about this user count as handled. */
export async function banUser(userId: string, hours: number | null = null, reason = ''): Promise<boolean> {
  const user = await getUser(userId);
  if (!user || !await restrictUser(userId, { durationHours: hours })) return false;
  if (useMemoryStore) {
    memoryStore.adminCloseReportsAbout(userId);
  } else {
    await query(
      `UPDATE reports SET resolution = 'banned', resolved_at = NOW()
       WHERE reported_user_id = $1 AND resolved_at IS NULL`,
      [userId],
    );
  }
  const timed = hours && (hours > 24 && hours % 24 === 0 ? `${hours / 24} days` : `${hours} hours`);
  const length = timed || 'permanent';
  logAdminAction('ban', userId, user.userId, reason ? `${length}: ${reason}` : length);
  return true;
}

export async function unbanUser(userId: string): Promise<boolean> {
  const user = await getUser(userId);
  if (!user) return false;
  if (useMemoryStore) memoryStore.setFlagged(userId, false);
  else await query('UPDATE users SET is_flagged = false, flagged_until = NULL WHERE id = $1', [userId]);
  logAdminAction('unban', userId, user.userId);
  return true;
}

/** One adjustment. Protects against a slip of the finger. */
export const MAX_COIN_ADJUSTMENT = 1_000_000;

export async function adjustCoins(
  userId: string,
  amount: number,
  description: string,
): Promise<{ ok: boolean; balance: number; error?: string }> {
  if (!Number.isInteger(amount) || amount === 0) {
    return { ok: false, balance: 0, error: 'Amount must be a non-zero whole number' };
  }
  if (Math.abs(amount) > MAX_COIN_ADJUSTMENT) {
    return { ok: false, balance: 0, error: `Amount can be at most ${MAX_COIN_ADJUSTMENT.toLocaleString('en')} coins` };
  }
  if (useMemoryStore) {
    const result = amount > 0
      ? { ok: true as const, balance: memoryStore.loadCoins(userId, amount) }
      : memoryStore.deductCoins(userId, Math.abs(amount), description);
    if (result.ok) {
      const u = memoryStore.adminGetUser(userId);
      logAdminAction('adjust_coins', userId, u?.userId ?? null, `${amount > 0 ? '+' : ''}${amount}: ${description}`);
    }
    return result.ok ? { ok: true, balance: result.balance } : { ok: false, balance: result.balance, error: 'Insufficient balance' };
  }
  const user = await getUser(userId);
  if (!user) return { ok: false, balance: 0, error: 'User not found' };
  const balance = await withTransaction((client) => (
    applyCoinChange(client, userId, amount, amount > 0 ? 'bonus' : 'spend', description)
  ));
  if (balance === null) {
    return { ok: false, balance: user.coinsBalance, error: 'Insufficient balance' };
  }
  logAdminAction('adjust_coins', userId, user.userId, `${amount > 0 ? '+' : ''}${amount}: ${description}`);
  return { ok: true, balance };
}

export async function setUserVerified(userId: string, verified: boolean): Promise<boolean> {
  if (useMemoryStore) {
    const ok = memoryStore.adminSetVerified(userId, verified);
    if (ok) {
      const u = memoryStore.adminGetUser(userId);
      logAdminAction(verified ? 'verify' : 'unverify', userId, u?.userId ?? null);
      if (verified) void notifyVerificationResult(userId, 'approved');
    }
    return ok;
  }
  const result = await query<{ user_id: string }>(
    `UPDATE users
     SET is_verified = $2,
         verification_status = CASE WHEN $2 THEN 'approved' ELSE NULL END,
         verification_id_card = NULL,
         verification_id_card_back = NULL,
         verification_selfie = NULL
     WHERE id = $1
     RETURNING user_id`,
    [userId, verified],
  );
  if (result.rows.length === 0) return false;
  logAdminAction(verified ? 'verify' : 'unverify', userId, result.rows[0].user_id);
  if (verified) void notifyVerificationResult(userId, 'approved');
  return true;
}

export async function rejectVerification(userId: string): Promise<boolean> {
  if (useMemoryStore) {
    const ok = memoryStore.adminRejectVerification(userId);
    if (ok) {
      const u = memoryStore.adminGetUser(userId);
      logAdminAction('reject_verification', userId, u?.userId ?? null);
      void notifyVerificationResult(userId, 'rejected');
    }
    return ok;
  }
  const result = await query<{ user_id: string }>(
    `UPDATE users
     SET is_verified = FALSE,
         verification_status = 'rejected',
         verification_id_card = NULL,
         verification_id_card_back = NULL,
         verification_selfie = NULL
     WHERE id = $1
     RETURNING user_id`,
    [userId],
  );
  if (result.rows.length === 0) return false;
  logAdminAction('reject_verification', userId, result.rows[0].user_id);
  void notifyVerificationResult(userId, 'rejected');
  return true;
}

export interface VerificationDocs {
  phone: string | null;
  idCardDataUrl: string | null;
  idCardBackDataUrl: string | null;
  selfieDataUrl: string | null;
}

export async function getVerificationDocs(userId: string): Promise<VerificationDocs | null> {
  const pictures = await getVerificationPictures(userId);
  if (!pictures) return null;
  const phone = useMemoryStore
    ? memoryStore.getUser(userId)?.verification_phone ?? null
    : (await query<{ verification_phone: string | null }>(
      'SELECT verification_phone FROM users WHERE id = $1',
      [userId],
    )).rows[0]?.verification_phone ?? null;
  if (pictures.verification_id_card || pictures.verification_selfie) {
    logAdminAction('view_verification_docs', userId, (await getUser(userId))?.userId ?? null);
  }
  return {
    phone,
    idCardDataUrl: pictures.verification_id_card,
    idCardBackDataUrl: pictures.verification_id_card_back,
    selfieDataUrl: pictures.verification_selfie,
  };
}

/** Everyone who sent documents, waiting ones first. A verified phone number alone is not a request. */
export async function listVerifications(): Promise<AdminUser[]> {
  if (useMemoryStore) return memoryStore.adminListVerifications();
  const result = await query<AdminUserRow>(
    `${ADMIN_USER_SELECT}
     WHERE u.is_verified OR u.verification_status IS NOT NULL OR ${PENDING_VERIFICATION}
     ORDER BY ${PENDING_VERIFICATION} DESC, u.created_at DESC LIMIT 200`,
  );
  return toAdminUsers(result.rows);
}
