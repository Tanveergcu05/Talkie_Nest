import { Router, Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { adminRateLimiter } from '../middleware/rateLimit.js';
import { asyncHandler } from '../middleware/errors.js';
import { secureCompareSecret } from '../utils/secureCompare.js';
import * as adminService from '../services/adminService.js';
import {
  getAdminAppConfig,
  updateRuntimeSettings,
  type AppRuntimeSettings,
} from '../services/appSettingsService.js';

const router = Router();

function adminGuard(req: Request, res: Response, next: NextFunction) {
  const key = req.headers['x-admin-key'];
  if (!secureCompareSecret(key, env.adminKey)) {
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

router.get('/stats', asyncHandler(async (_req, res) => {
  res.json(await adminService.getStats());
}));

/** Force-update, OTP/Firebase status, coin product catalog — admin control panel. */
router.get('/app-config', asyncHandler(async (_req, res) => {
  res.json(await getAdminAppConfig());
}));

router.patch('/app-config', asyncHandler(async (req, res) => {
  try {
    const body = (req.body || {}) as Partial<AppRuntimeSettings>;
    const settings = await updateRuntimeSettings({
      minAppVersion: body.minAppVersion,
      latestAppVersion: body.latestAppVersion,
      forceUpdateMessage: body.forceUpdateMessage,
      androidStoreUrl: body.androidStoreUrl,
      iosStoreUrl: body.iosStoreUrl,
    });
    adminService.logAdminAction('update_app_config', 'app', null, JSON.stringify({
      minAppVersion: settings.minAppVersion,
      latestAppVersion: settings.latestAppVersion,
    }));
    res.json(await getAdminAppConfig());
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not update settings';
    res.status(400).json({ error: msg });
  }
}));

router.get('/users', asyncHandler(async (req, res) => {
  const result = await adminService.listUsers({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    flagged: parseBool(req.query.flagged),
    verified: parseBool(req.query.verified),
    online: parseBool(req.query.online),
    limit: req.query.limit ? parseInt(String(req.query.limit), 10) : 100,
    offset: req.query.offset ? parseInt(String(req.query.offset), 10) : 0,
  });
  res.json(result);
}));

router.get('/users/:userId', asyncHandler(async (req, res) => {
  const user = await adminService.getUser(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
}));

router.get('/users/:userId/coin-overview', asyncHandler(async (req, res) => {
  const overview = await adminService.getUserCoinOverview(req.params.userId);
  if (!overview) return res.status(404).json({ error: 'User not found' });
  res.json(overview);
}));

router.get('/reports', asyncHandler(async (_req, res) => {
  res.json({ reports: await adminService.listReports() });
}));

router.delete('/reports/:reportId', asyncHandler(async (req, res) => {
  const ok = await adminService.dismissReport(req.params.reportId);
  if (!ok) return res.status(404).json({ error: 'Report not found' });
  adminService.logAdminAction('dismiss_report', req.params.reportId, null);
  res.json({ ok: true });
}));

/** 24h ban from reports (user sees report-related restriction message). */
router.post('/ban-reports/:userId', asyncHandler(async (req, res) => {
  const ok = await adminService.banUserForReports(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
}));

router.get('/users/:userId/chats', asyncHandler(async (req, res) => {
  const user = await adminService.getUser(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ chats: await adminService.listUserChats(req.params.userId) });
}));

router.get('/chats/:chatId/messages', asyncHandler(async (req, res) => {
  const data = await adminService.getChatMessages(req.params.chatId);
  if (!data) return res.status(404).json({ error: 'Chat not found' });
  res.json(data);
}));

/** Global purchase history only (Play/App Store). Free/daily claims are not listed here. */
router.get('/transactions', asyncHandler(async (req, res) => {
  const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 200;
  res.json({ transactions: await adminService.listTransactions(limit) });
}));

router.get('/verifications', asyncHandler(async (_req, res) => {
  res.json({ users: await adminService.listVerifications() });
}));

router.get('/audit-log', asyncHandler(async (req, res) => {
  const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
  res.json({ entries: await adminService.getAuditLog(limit) });
}));

router.post('/ban/:userId', asyncHandler(async (req, res) => {
  const ok = await adminService.banUser(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
}));

router.post('/unban/:userId', asyncHandler(async (req, res) => {
  const ok = await adminService.unbanUser(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
}));

router.post('/users/:userId/coins', asyncHandler(async (req, res) => {
  const { amount, description } = req.body as { amount?: number; description?: string };
  if (amount === undefined) return res.status(400).json({ error: 'amount is required' });
  const result = await adminService.adjustCoins(
    req.params.userId,
    Number(amount),
    description || 'Admin adjustment',
  );
  if (!result.ok) return res.status(400).json({ error: result.error, balance: result.balance });
  res.json(result);
}));

router.post('/users/:userId/verify', asyncHandler(async (req, res) => {
  const ok = await adminService.setUserVerified(req.params.userId, true);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
}));

router.post('/users/:userId/unverify', asyncHandler(async (req, res) => {
  const ok = await adminService.setUserVerified(req.params.userId, false);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
}));

router.post('/users/:userId/reject-verification', asyncHandler(async (req, res) => {
  const ok = await adminService.rejectVerification(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
}));

router.get('/users/:userId/verification-docs', asyncHandler(async (req, res) => {
  const docs = await adminService.getVerificationDocs(req.params.userId);
  if (!docs) return res.status(404).json({ error: 'User not found' });
  res.json({ docs });
}));

export default router;
