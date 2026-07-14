import { randomUUID } from 'crypto';
import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import * as matchService from './matchService.js';
import { getIo } from '../sockets/io.js';
import { sendPushToUser } from './pushService.js';

export interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  activeChats: number;
  flaggedUsers: number;
  totalReports: number;
  totalMessages: number;
}

export interface AdminUser {
  id: string;
  userId: string;
  displayName: string;
  gender: string | null;
  age: number | null;
  coinsBalance: number;
  isFlagged: boolean;
  isVerified: boolean;
  verificationStatus?: string | null;
  online: boolean;
  createdAt: string | null;
  hasPurchasedCoins?: boolean;
  verificationPhone?: string | null;
}

export interface AdminReport {
  id: string;
  reporterId: string;
  reporterDisplayId: string | null;
  reportedUserId: string;
  reportedDisplayId: string | null;
  reason: string | null;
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
  const socketId = await matchService.getSocketId(userId);
  const io = getIo();
  if (socketId && io) {
    io.to(socketId).emit('account_restricted', {
      message: 'Your account has been restricted by an administrator.',
    });
    io.sockets.sockets.get(socketId)?.disconnect(true);
  }
  await matchService.setUserOffline(userId);
  await matchService.leaveQueue(userId);
}

export async function getStats(): Promise<AdminStats> {
  if (useMemoryStore) return memoryStore.adminStats();
  const [users, flagged, chats, reports, messages] = await Promise.all([
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users'),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users WHERE is_flagged = true'),
    query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM chats WHERE mode = 'p2p'`),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM reports'),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM messages'),
  ]);
  return {
    totalUsers: users.rows[0]?.n ?? 0,
    onlineUsers: await matchService.getOnlineCount(),
    activeChats: chats.rows[0]?.n ?? 0,
    flaggedUsers: flagged.rows[0]?.n ?? 0,
    totalReports: reports.rows[0]?.n ?? 0,
    totalMessages: messages.rows[0]?.n ?? 0,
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
    conditions.push(`(display_name ILIKE $${idx} OR user_id ILIKE $${idx} OR id::text ILIKE $${idx})`);
    vals.push(`%${q}%`);
    idx += 1;
  }
  if (filters.flagged === true) conditions.push('is_flagged = true');
  if (filters.flagged === false) conditions.push('is_flagged = false');
  if (filters.verified === true) conditions.push('is_verified = true');
  if (filters.verified === false) conditions.push('is_verified = false');
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const countResult = await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM users ${where}`, vals);
  const limit = filters.limit ?? 100;
  const offset = filters.offset ?? 0;
  const result = await query<{
    id: string; user_id: string; display_name: string; gender: string | null;
    age: number | null; coins_balance: number; is_flagged: boolean;
    is_verified: boolean; created_at: string; has_purchased_coins: boolean;
    verification_phone: string | null;
  }>(
    `SELECT id, user_id, display_name, gender, age, coins_balance, is_flagged, is_verified,
            created_at, has_purchased_coins, verification_phone
     FROM users ${where} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
    [...vals, limit, offset],
  );
  const users = await Promise.all(result.rows.map(async (u) => ({
    id: u.id,
    userId: u.user_id,
    displayName: u.display_name,
    gender: u.gender,
    age: u.age,
    coinsBalance: u.coins_balance,
    isFlagged: u.is_flagged,
    isVerified: u.is_verified,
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
    verification_phone: string | null;
  }>(
    `SELECT id, user_id, display_name, gender, age, coins_balance, is_flagged, is_verified,
            created_at, has_purchased_coins, verification_phone
     FROM users WHERE id = $1`,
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
    created_at: string; reporter_display_id: string | null; reported_display_id: string | null;
  }>(
    `SELECT r.id, r.reporter_id, r.reported_user_id, r.reason, r.created_at,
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
    reason: r.reason,
    createdAt: r.created_at,
  }));
}

export async function dismissReport(reportId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.adminDismissReport(reportId);
  const result = await query('DELETE FROM reports WHERE id = $1 RETURNING id', [reportId]);
  return result.rows.length > 0;
}

export async function listTransactions(limit = 200): Promise<AdminTransaction[]> {
  if (useMemoryStore) return memoryStore.adminListTransactions(limit);
  const result = await query<{
    id: string; user_id: string; amount: number; type: string;
    description: string; created_at: string; display_id: string | null;
  }>(
    `SELECT t.id, t.user_id, t.amount, t.type, t.description, t.created_at, u.user_id AS display_id
     FROM coin_transactions t LEFT JOIN users u ON u.id = t.user_id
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
    'UPDATE users SET is_flagged = false WHERE id = $1 RETURNING id, user_id',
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
  if (!Number.isFinite(amount) || amount === 0) {
    return { ok: false, balance: 0, error: 'Amount must be a non-zero number' };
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
  if (amount < 0 && user.coinsBalance < Math.abs(amount)) {
    return { ok: false, balance: user.coinsBalance, error: 'Insufficient balance' };
  }
  const type = amount > 0 ? 'bonus' : 'spend';
  await query(
    `INSERT INTO coin_transactions (user_id, amount, type, description) VALUES ($1, $2, $3, $4)`,
    [userId, amount, type, description],
  );
  const updated = await query<{ coins_balance: number }>(
    `UPDATE users SET coins_balance = coins_balance + $2 WHERE id = $1 RETURNING coins_balance`,
    [userId, amount],
  );
  const balance = updated.rows[0]?.coins_balance ?? 0;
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
         avatar_uri = CASE WHEN $2 THEN COALESCE(avatar_uri, verification_selfie) ELSE avatar_uri END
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
     SET is_verified = FALSE, verification_status = 'rejected'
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
  selfieDataUrl: string | null;
}

export async function getVerificationDocs(userId: string): Promise<VerificationDocs | null> {
  if (useMemoryStore) {
    const u = memoryStore.getUser(userId);
    if (!u) return null;
    return {
      phone: u.verification_phone ?? null,
      idCardDataUrl: u.verification_id_card ?? null,
      selfieDataUrl: u.verification_selfie ?? null,
    };
  }
  const result = await query<{
    verification_phone: string | null;
    verification_id_card: string | null;
    verification_selfie: string | null;
  }>(
    `SELECT verification_phone, verification_id_card, verification_selfie
     FROM users WHERE id = $1`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    phone: row.verification_phone,
    idCardDataUrl: row.verification_id_card,
    selfieDataUrl: row.verification_selfie,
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
    isFlagged: u.is_flagged,
    isVerified: u.is_verified,
    verificationStatus: u.verification_status,
    verificationPhone: u.verification_phone,
    online: await matchService.isUserOnline(u.id),
    createdAt: u.created_at,
  })));
}
