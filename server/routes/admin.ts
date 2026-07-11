import { Router, Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';
import * as matchService from '../services/matchService.js';

const router = Router();

function adminGuard(req: Request, res: Response, next: NextFunction) {
  const key = req.headers['x-admin-key'];
  if (!key || key !== env.adminKey) {
    return res.status(401).json({ error: 'Admin key required' });
  }
  next();
}

router.use(adminGuard);

router.get('/stats', async (_req, res) => {
  if (useMemoryStore) return res.json(memoryStore.adminStats());
  const [users, flagged, chats, reports, messages] = await Promise.all([
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users'),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users WHERE is_flagged = true'),
    query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM chats WHERE mode = 'p2p'`),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM reports'),
    query<{ n: number }>('SELECT COUNT(*)::int AS n FROM messages'),
  ]);
  res.json({
    totalUsers: users.rows[0]?.n ?? 0,
    onlineUsers: await matchService.getOnlineCount(),
    activeChats: chats.rows[0]?.n ?? 0,
    flaggedUsers: flagged.rows[0]?.n ?? 0,
    totalReports: reports.rows[0]?.n ?? 0,
    totalMessages: messages.rows[0]?.n ?? 0,
  });
});

router.get('/users', async (_req, res) => {
  if (useMemoryStore) return res.json({ users: memoryStore.adminListUsers() });
  const result = await query<{
    id: string; user_id: string; display_name: string; gender: string | null;
    age: number | null; coins_balance: number; is_flagged: boolean;
    is_verified: boolean; created_at: string;
  }>(
    `SELECT id, user_id, display_name, gender, age, coins_balance, is_flagged, is_verified, created_at
     FROM users ORDER BY created_at DESC LIMIT 500`,
  );
  const users = await Promise.all(result.rows.map(async (u) => ({
    id: u.id, userId: u.user_id, displayName: u.display_name,
    gender: u.gender, age: u.age, coinsBalance: u.coins_balance,
    isFlagged: u.is_flagged, isVerified: u.is_verified,
    online: await matchService.isUserOnline(u.id), createdAt: u.created_at,
  })));
  res.json({ users });
});

router.get('/reports', async (_req, res) => {
  if (useMemoryStore) return res.json({ reports: memoryStore.adminListReports() });
  const result = await query<{
    reporter_id: string; reported_user_id: string; reason: string | null; created_at: string;
    reporter_display_id: string | null; reported_display_id: string | null;
  }>(
    `SELECT r.reporter_id, r.reported_user_id, r.reason, r.created_at,
            ru.user_id AS reporter_display_id, tu.user_id AS reported_display_id
     FROM reports r
     LEFT JOIN users ru ON ru.id = r.reporter_id
     LEFT JOIN users tu ON tu.id = r.reported_user_id
     ORDER BY r.created_at DESC LIMIT 500`,
  );
  res.json({
    reports: result.rows.map((r) => ({
      reporterId: r.reporter_id,
      reporterDisplayId: r.reporter_display_id,
      reportedUserId: r.reported_user_id,
      reportedDisplayId: r.reported_display_id,
      reason: r.reason,
      createdAt: r.created_at,
    })),
  });
});

router.get('/transactions', async (_req, res) => {
  if (useMemoryStore) return res.json({ transactions: memoryStore.adminListTransactions() });
  const result = await query<{
    id: string; user_id: string; amount: number; type: string;
    description: string; created_at: string; display_id: string | null;
  }>(
    `SELECT t.id, t.user_id, t.amount, t.type, t.description, t.created_at, u.user_id AS display_id
     FROM coin_transactions t LEFT JOIN users u ON u.id = t.user_id
     ORDER BY t.created_at DESC LIMIT 200`,
  );
  res.json({
    transactions: result.rows.map((t) => ({
      id: t.id, userId: t.user_id, displayId: t.display_id,
      amount: t.amount, type: t.type, description: t.description, createdAt: t.created_at,
    })),
  });
});

router.post('/ban/:userId', async (req, res) => {
  const target = req.params.userId;
  if (useMemoryStore) {
    const ok = memoryStore.setFlagged(target, true);
    if (!ok) return res.status(404).json({ error: 'User not found' });
    return res.json({ ok: true });
  }
  const result = await query('UPDATE users SET is_flagged = true WHERE id = $1 RETURNING id', [target]);
  if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

router.post('/unban/:userId', async (req, res) => {
  const target = req.params.userId;
  if (useMemoryStore) {
    const ok = memoryStore.setFlagged(target, false);
    if (!ok) return res.status(404).json({ error: 'User not found' });
    return res.json({ ok: true });
  }
  const result = await query('UPDATE users SET is_flagged = false WHERE id = $1 RETURNING id', [target]);
  if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

export default router;
