import { Router, Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { adminRateLimiter } from '../middleware/rateLimit.js';
import * as adminService from '../services/adminService.js';

const router = Router();

function adminGuard(req: Request, res: Response, next: NextFunction) {
  const key = req.headers['x-admin-key'];
  if (!key || key !== env.adminKey) {
    return res.status(401).json({ error: 'Admin key required' });
  }
  next();
}

function parseBool(val: unknown): boolean | undefined {
  if (val === 'true' || val === '1') return true;
  if (val === 'false' || val === '0') return false;
  return undefined;
}

router.use(adminGuard);
router.use(adminRateLimiter);

router.get('/stats', async (_req, res) => {
  res.json(await adminService.getStats());
});

router.get('/users', async (req, res) => {
  const result = await adminService.listUsers({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    flagged: parseBool(req.query.flagged),
    verified: parseBool(req.query.verified),
    online: parseBool(req.query.online),
    limit: req.query.limit ? parseInt(String(req.query.limit), 10) : 100,
    offset: req.query.offset ? parseInt(String(req.query.offset), 10) : 0,
  });
  res.json(result);
});

router.get('/users/:userId', async (req, res) => {
  const user = await adminService.getUser(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

router.get('/reports', async (_req, res) => {
  res.json({ reports: await adminService.listReports() });
});

router.delete('/reports/:reportId', async (req, res) => {
  const ok = await adminService.dismissReport(req.params.reportId);
  if (!ok) return res.status(404).json({ error: 'Report not found' });
  adminService.logAdminAction('dismiss_report', req.params.reportId, null);
  res.json({ ok: true });
});

router.get('/transactions', async (req, res) => {
  const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 200;
  res.json({ transactions: await adminService.listTransactions(limit) });
});

router.get('/verifications', async (_req, res) => {
  res.json({ users: await adminService.listVerifications() });
});

router.get('/audit-log', async (req, res) => {
  const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
  res.json({ entries: await adminService.getAuditLog(limit) });
});

router.post('/ban/:userId', async (req, res) => {
  const ok = await adminService.banUser(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

router.post('/unban/:userId', async (req, res) => {
  const ok = await adminService.unbanUser(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

router.post('/users/:userId/coins', async (req, res) => {
  const { amount, description } = req.body as { amount?: number; description?: string };
  if (amount === undefined) return res.status(400).json({ error: 'amount is required' });
  const result = await adminService.adjustCoins(
    req.params.userId,
    Number(amount),
    description || 'Admin adjustment',
  );
  if (!result.ok) return res.status(400).json({ error: result.error, balance: result.balance });
  res.json(result);
});

router.post('/users/:userId/verify', async (req, res) => {
  const ok = await adminService.setUserVerified(req.params.userId, true);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

router.post('/users/:userId/unverify', async (req, res) => {
  const ok = await adminService.setUserVerified(req.params.userId, false);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

router.post('/users/:userId/reject-verification', async (req, res) => {
  const ok = await adminService.rejectVerification(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

router.get('/users/:userId/verification-docs', async (req, res) => {
  const docs = await adminService.getVerificationDocs(req.params.userId);
  if (!docs) return res.status(404).json({ error: 'User not found' });
  res.json({ docs });
});

export default router;
