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
import {
  REPORT_BAN_DURATION_HOURS,
  clearRestriction,
  restrictUser,
  type RestrictionSource,
} from './accountService.js';

export interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  activeChats: number;
  flaggedUsers: number;
  totalReports: number;
  totalMessages: number;
  /** Docs submitted, awaiting admin approve/reject (not yet verified badge). */
  pendingVerifications: number;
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
  rewardClaims: AdminRewardClaimSummary;
}

export interface AdminReport {
  id: string;
  reporterId: string;
  reporterDisplayId: string | null;
  reportedUserId: string;
  reportedDisplayId: string | null;
  chatId: string | null;
  reason: string | null;
  createdAt: string;
}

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

export interface UserListFilters {
  search?: string;
  flagged?: boolean;
  verified?: boolean;
  online?: boolean;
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

export async function kickRestrictedUser(userId: string): Promise<void> {
  await restrictUser(userId, { source: 'admin' });
}

export async function getStats(): Promise<AdminStats> {
  if (useMemoryStore) return memoryStore.adminStats();
  const [users, flagged, chats, reports, messages, pendingVerif] = await Promise.all([
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users'),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users WHERE is_flagged = true'),
    query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM chats WHERE mode = 'p2p'`),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM reports'),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM messages'),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM users
       WHERE verification_status = 'pending'
          OR (
            is_verified = false
            AND (verification_status IS NULL OR verification_status NOT IN ('approved', 'rejected'))
            AND (verification_selfie IS NOT NULL OR verification_id_card IS NOT NULL)
          )`,
    ),
  ]);
  return {
    totalUsers: users.rows[0]?.n ?? 0,
    onlineUsers: await matchService.getOnlineCount(),
    activeChats: chats.rows[0]?.n ?? 0,
    flaggedUsers: flagged.rows[0]?.n ?? 0,
    totalReports: reports.rows[0]?.n ?? 0,
    totalMessages: messages.rows[0]?.n ?? 0,
    pendingVerifications: pendingVerif.rows[0]?.n ?? 0,
  };
}

function filterUsers(users: AdminUser[], filters: UserListFilters): AdminUser[] {
  let list = users;
  const q = filters.search?.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q)
        || u.userId.toLowerCase().includes(q)
        || u.id.toLowerCase().includes(q),
    );
  }
  if (filters.flagged === true) list = list.filter((u) => u.isFlagged);
  if (filters.flagged === false) list = list.filter((u) => !u.isFlagged);
  if (filters.verified === true) list = list.filter((u) => u.isVerified);
  if (filters.verified === false) list = list.filter((u) => !u.isVerified);
  if (filters.online === true) list = list.filter((u) => u.online);
  if (filters.online === false) list = list.filter((u) => !u.online);
  const offset = filters.offset ?? 0;
  const limit = filters.limit ?? 100;
  return list.slice(offset, offset + limit);
}

export async function listUsers(filters: UserListFilters = {}): Promise<{ users: AdminUser[]; total: number }> {
  if (useMemoryStore) {
    const all = memoryStore.adminListUsers() as AdminUser[];
    return { users: filterUsers(all, filters), total: all.length };
  }
  const conditions: string[] = [];
  const vals: unknown[] = [];
  let idx = 1;
  const q = filters.search?.trim();
  if (q) {
    conditions.push(`(u.display_name ILIKE $${idx} OR u.user_id ILIKE $${idx} OR u.id::text ILIKE $${idx})`);
    vals.push(`%${q}%`);
    idx += 1;
  }
  if (filters.flagged === true) conditions.push('u.is_flagged = true');
  if (filters.flagged === false) conditions.push('u.is_flagged = false');
  if (filters.verified === true) conditions.push('u.is_verified = true');
  if (filters.verified === false) conditions.push('u.is_verified = false');
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const countResult = await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM users u ${where}`, vals);
  const limit = filters.limit ?? 100;
  const offset = filters.offset ?? 0;
  const result = await query<{
    id: string; user_id: string; display_name: string; gender: string | null;
    age: number | null; coins_balance: number; is_flagged: boolean;
    is_verified: boolean; verification_status: string | null; created_at: string;
    has_purchased_coins: boolean; verification_phone: string | null; purchased_coins_total: number;
  }>(
    `SELECT u.id, u.user_id, u.display_name, u.gender, u.age, u.coins_balance, u.is_flagged, u.is_verified,
            u.verification_status, u.created_at, u.has_purchased_coins, u.verification_phone,
            COALESCE(p.purchased_total, 0)::int AS purchased_coins_total
     FROM users u
     LEFT JOIN (
       SELECT user_id, SUM(amount)::int AS purchased_total
       FROM coin_transactions
       WHERE type = 'purchase'
       GROUP BY user_id
     ) p ON p.user_id = u.id
     ${where} ORDER BY u.created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
    [...vals, limit, offset],
  );
  const users = await Promise.all(result.rows.map(async (u) => ({
    id: u.id,
    userId: u.user_id,
    displayName: u.display_name,
    gender: u.gender,
    age: u.age,
    coinsBalance: u.coins_balance,
    purchasedCoinsTotal: u.purchased_coins_total,
    isFlagged: u.is_flagged,
    isVerified: u.is_verified,
    verificationStatus: u.verification_status,
    hasPurchasedCoins: u.has_purchased_coins,
    verificationPhone: u.verification_phone,
    online: await matchService.isUserOnline(u.id),
    createdAt: u.created_at,
  })));
  return { users, total: countResult.rows[0]?.n ?? 0 };
}

export async function getUser(userId: string): Promise<AdminUser | null> {
  if (useMemoryStore) return memoryStore.adminGetUser(userId);
  const result = await query<{
    id: string; user_id: string; display_name: string; gender: string | null;
    age: number | null; coins_balance: number; is_flagged: boolean;
    is_verified: boolean; created_at: string; has_purchased_coins: boolean;
    verification_phone: string | null; purchased_coins_total: number;
  }>(
    `SELECT u.id, u.user_id, u.display_name, u.gender, u.age, u.coins_balance, u.is_flagged, u.is_verified,
            u.created_at, u.has_purchased_coins, u.verification_phone,
            COALESCE(p.purchased_total, 0)::int AS purchased_coins_total
     FROM users u
     LEFT JOIN (
       SELECT user_id, SUM(amount)::int AS purchased_total
       FROM coin_transactions
       WHERE type = 'purchase'
       GROUP BY user_id
     ) p ON p.user_id = u.id
     WHERE u.id = $1`,
    [userId],
  );
  const u = result.rows[0];
  if (!u) return null;
  return {
    id: u.id,
    userId: u.user_id,
    displayName: u.display_name,
    gender: u.gender,
    age: u.age,
    coinsBalance: u.coins_balance,
    purchasedCoinsTotal: u.purchased_coins_total,
    isFlagged: u.is_flagged,
    isVerified: u.is_verified,
    hasPurchasedCoins: u.has_purchased_coins,
    verificationPhone: u.verification_phone,
    online: await matchService.isUserOnline(u.id),
    createdAt: u.created_at,
  };
}

export async function listReports(): Promise<AdminReport[]> {
  if (useMemoryStore) return memoryStore.adminListReports();
  const result = await query<{
    id: string; reporter_id: string; reported_user_id: string; reason: string | null;
    chat_id: string | null;
    created_at: string; reporter_display_id: string | null; reported_display_id: string | null;
  }>(
    `SELECT r.id, r.reporter_id, r.reported_user_id, r.reason, r.chat_id, r.created_at,
            ru.user_id AS reporter_display_id, tu.user_id AS reported_display_id
     FROM reports r
     LEFT JOIN users ru ON ru.id = r.reporter_id
     LEFT JOIN users tu ON tu.id = r.reported_user_id
     ORDER BY r.created_at DESC LIMIT 500`,
  );
  return result.rows.map((r) => ({
    id: r.id,
    reporterId: r.reporter_id,
    reporterDisplayId: r.reporter_display_id,
    reportedUserId: r.reported_user_id,
    reportedDisplayId: r.reported_display_id,
    chatId: r.chat_id,
    reason: r.reason,
    createdAt: r.created_at,
  }));
}

/** What the server kept of the chat when the report was made. Null: nothing was kept. */
export async function getReportEvidence(reportId: string): Promise<ReportEvidence[] | null> {
  if (useMemoryStore) return null;
  const result = await query<{ evidence: string | null; reported_user_id: string | null }>(
    'SELECT evidence, reported_user_id FROM reports WHERE id = $1',
    [reportId],
  );
  const row = result.rows[0];
  const json = row?.evidence && row.reported_user_id ? open(row.evidence, row.reported_user_id) : null;
  if (!json) return null;
  logAdminAction('view_report_evidence', row.reported_user_id, null);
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
  logAdminAction('remove_photo', userId, null);
  return true;
}

export async function dismissReport(reportId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.adminDismissReport(reportId);
  const result = await query('DELETE FROM reports WHERE id = $1 RETURNING id', [reportId]);
  return result.rows.length > 0;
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

  const chat = await query<{ id: string }>('SELECT id FROM chats WHERE id = $1', [chatId]);
  if (!chat.rows[0]) return null;

  const result = await query<{
    id: string; sender_id: string | null; body: string | null; content_type: string;
    is_view_once: boolean; deleted_for: string | null; created_at: string;
    sender_display_id: string | null; sender_display_name: string | null;
  }>(
    `SELECT m.id, m.sender_id, m.body, m.content_type, m.is_view_once, m.deleted_for, m.created_at,
            u.user_id AS sender_display_id, u.display_name AS sender_display_name
     FROM messages m
     LEFT JOIN users u ON u.id = m.sender_id
     WHERE m.chat_id = $1 AND m.is_deleted = false
     ORDER BY m.created_at ASC
     LIMIT 500`,
    [chatId],
  );

  return {
    chatId,
    messages: result.rows.map((m) => ({
      id: m.id,
      senderId: m.sender_id,
      senderDisplayId: m.sender_display_id,
      senderDisplayName: m.sender_display_name,
      body: m.is_view_once && m.deleted_for ? '[view once]' : openText(m.body, chatId),
      contentType: m.content_type,
      createdAt: m.created_at,
    })),
  };
}

/** Admin 24h ban from reports queue — notifies user. */
export async function banUserForReports(userId: string): Promise<boolean> {
  const user = useMemoryStore
    ? memoryStore.adminGetUser(userId)
    : await getUser(userId);
  if (!user) return false;
  await restrictUser(userId, {
    durationHours: REPORT_BAN_DURATION_HOURS,
    source: 'reports',
  });
  logAdminAction('ban', userId, user.userId, `24h ban due to reports`);
  return true;
}

/** Admin purchase history — Play/App Store purchase credits only. */
export async function listTransactions(limit = 200): Promise<AdminTransaction[]> {
  if (useMemoryStore) return memoryStore.adminListTransactions(limit);
  const result = await query<{
    id: string; user_id: string; amount: number; type: string;
    description: string; created_at: string; display_id: string | null;
  }>(
    `SELECT t.id, t.user_id, t.amount, t.type, t.description, t.created_at, u.user_id AS display_id
     FROM coin_transactions t LEFT JOIN users u ON u.id = t.user_id
     WHERE t.type = 'purchase'
     ORDER BY t.created_at DESC LIMIT $1`,
    [limit],
  );
  return result.rows.map((t) => ({
    id: t.id,
    userId: t.user_id,
    displayId: t.display_id,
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

  const [purchasesResult, dailyResult, welcomeResult] = await Promise.all([
    query<{
      id: string; user_id: string; amount: number; type: string;
      description: string; created_at: string; display_id: string | null;
    }>(
      `SELECT t.id, t.user_id, t.amount, t.type, t.description, t.created_at, u.user_id AS display_id
       FROM coin_transactions t LEFT JOIN users u ON u.id = t.user_id
       WHERE t.user_id = $1 AND t.type = 'purchase'
       ORDER BY t.created_at DESC LIMIT 100`,
      [userId],
    ),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM coin_transactions
       WHERE user_id = $1 AND type = 'bonus' AND description LIKE 'Daily reward%'`,
      [userId],
    ),
    query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM coin_transactions
       WHERE user_id = $1 AND type = 'welcome'`,
      [userId],
    ),
  ]);

  return {
    coinsBalance: user.coinsBalance,
    purchasedCoinsTotal: user.purchasedCoinsTotal,
    hasPurchasedCoins: user.hasPurchasedCoins ?? false,
    purchases: purchasesResult.rows.map((t) => ({
      id: t.id,
      userId: t.user_id,
      displayId: t.display_id,
      amount: t.amount,
      type: t.type,
      description: t.description,
      createdAt: t.created_at,
    })),
    rewardClaims: {
      dailyRewardClaims: dailyResult.rows[0]?.n ?? 0,
      welcomeBonusClaims: welcomeResult.rows[0]?.n ?? 0,
    },
  };
}

export async function banUser(userId: string): Promise<boolean> {
  if (useMemoryStore) {
    const u = memoryStore.adminGetUser(userId);
    const ok = memoryStore.setFlagged(userId, true);
    if (ok) {
      await kickRestrictedUser(userId);
      logAdminAction('ban', userId, u?.userId ?? null);
    }
    return ok;
  }
  const result = await query<{ id: string; user_id: string }>(
    'UPDATE users SET is_flagged = true WHERE id = $1 RETURNING id, user_id',
    [userId],
  );
  if (result.rows.length === 0) return false;
  await kickRestrictedUser(userId);
  logAdminAction('ban', userId, result.rows[0].user_id);
  return true;
}

export async function unbanUser(userId: string): Promise<boolean> {
  if (useMemoryStore) {
    const u = memoryStore.adminGetUser(userId);
    const ok = memoryStore.setFlagged(userId, false);
    if (ok && u) logAdminAction('unban', userId, u.userId);
    return ok;
  }
  const result = await query<{ id: string; user_id: string }>(
    'UPDATE users SET is_flagged = false, flagged_until = NULL WHERE id = $1 RETURNING id, user_id',
    [userId],
  );
  if (result.rows.length === 0) return false;
  logAdminAction('unban', userId, result.rows[0].user_id);
  return true;
}

export async function adjustCoins(
  userId: string,
  amount: number,
  description: string,
): Promise<{ ok: boolean; balance: number; error?: string }> {
  if (!Number.isInteger(amount) || amount === 0) {
    return { ok: false, balance: 0, error: 'Amount must be a non-zero whole number' };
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
    logAdminAction('view_verification_docs', userId, null);
  }
  return {
    phone,
    idCardDataUrl: pictures.verification_id_card,
    idCardBackDataUrl: pictures.verification_id_card_back,
    selfieDataUrl: pictures.verification_selfie,
  };
}

export async function listVerifications(): Promise<AdminUser[]> {
  if (useMemoryStore) return memoryStore.adminListVerifications();
  const result = await query<{
    id: string; user_id: string; display_name: string; gender: string | null;
    age: number | null; coins_balance: number; is_flagged: boolean;
    is_verified: boolean; verification_status: string | null; created_at: string;
    verification_phone: string | null;
  }>(
    `SELECT id, user_id, display_name, gender, age, coins_balance, is_flagged, is_verified,
            verification_status, created_at, verification_phone
     FROM users
     WHERE verification_phone IS NOT NULL OR verification_selfie IS NOT NULL
     ORDER BY created_at DESC LIMIT 200`,
  );
  return Promise.all(result.rows.map(async (u) => ({
    id: u.id,
    userId: u.user_id,
    displayName: u.display_name,
    gender: u.gender,
    age: u.age,
    coinsBalance: u.coins_balance,
    purchasedCoinsTotal: 0,
    isFlagged: u.is_flagged,
    isVerified: u.is_verified,
    verificationStatus: u.verification_status,
    verificationPhone: u.verification_phone,
    online: await matchService.isUserOnline(u.id),
    createdAt: u.created_at,
  })));
}
