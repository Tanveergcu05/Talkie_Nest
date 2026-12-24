import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { adminRateLimiter, failedAdminKeyLimiter } from '../middleware/rateLimit.js';
import { secureCompareSecret } from '../utils/secureCompare.js';
import { isUuid } from '../utils/ids.js';
import { MAX_BAN_HOURS } from '../services/adminService.js';
import * as adminService from '../services/adminService.js';
import {
  getAdminAppConfig,
  SettingsError,
  updateRuntimeSettings,
  type AppRuntimeSettings,
} from '../services/appSettingsService.js';
import { asyncRouter } from '../utils/asyncRouter.js';

const router = asyncRouter();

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

function parseCount(val: unknown, fallback: number, max: number): number {
  const n = Number(val);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : fallback;
}

const SORTS: adminService.UserSort[] = ['newest', 'oldest', 'balance', 'purchased'];

// Limiters first: wrong keys must be counted too, or the key can be guessed without limit.
router.use(adminRateLimiter);
router.use(failedAdminKeyLimiter);
router.use(adminGuard);

router.get('/stats', async (req, res) => {
  res.json(await adminService.getStats(typeof req.query.tz === 'string' ? req.query.tz : undefined));
});

/** Force-update, OTP/Firebase status, coin product catalog — admin control panel. */
router.get('/app-config', async (_req, res) => {
  res.json(await getAdminAppConfig());
});

router.patch('/app-config', async (req, res) => {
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
    if (!(err instanceof SettingsError)) throw err;
    res.status(400).json({ error: err.message });
  }
});

router.get('/users', async (req, res) => {
  const result = await adminService.listUsers({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    flagged: parseBool(req.query.flagged),
    verified: parseBool(req.query.verified),
    online: parseBool(req.query.online),
    reported: parseBool(req.query.reported),
    sort: SORTS.find((s) => s === req.query.sort),
    limit: parseCount(req.query.limit, 100, 500),
    offset: parseCount(req.query.offset, 0, 10_000_000),
  });
  res.json(result);
});

router.get('/users/:userId', async (req, res) => {
  const user = await adminService.getUser(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

router.get('/users/:userId/coin-overview', async (req, res) => {
  const overview = await adminService.getUserCoinOverview(req.params.userId);
  if (!overview) return res.status(404).json({ error: 'User not found' });
  res.json(overview);
});

router.get('/reports', async (req, res) => {
  const reports = await adminService.listReports({
    open: parseBool(req.query.open),
    userId: typeof req.query.userId === 'string' ? req.query.userId : undefined,
  });
  res.json({ reports });
});

router.get('/reports/:reportId/evidence', async (req, res) => {
  res.json({ evidence: isUuid(req.params.reportId) ? await adminService.getReportEvidence(req.params.reportId) : null });
});

router.post('/users/:userId/remove-photo', async (req, res) => {
  const ok = isUuid(req.params.userId) && await adminService.removeProfilePhoto(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

/** Closes the report. It stays on record. */
router.delete('/reports/:reportId', async (req, res) => {
  const ok = await adminService.dismissReport(req.params.reportId);
  if (!ok) return res.status(404).json({ error: 'Report not found' });
  res.json({ ok: true });
});

router.post('/reports/:reportId/reopen', async (req, res) => {
  const ok = await adminService.reopenReport(req.params.reportId);
  if (!ok) return res.status(404).json({ error: 'Report not found' });
  res.json({ ok: true });
});

router.get('/users/:userId/chats', async (req, res) => {
  const user = await adminService.getUser(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ chats: await adminService.listUserChats(req.params.userId) });
});

router.get('/chats/:chatId/messages', async (req, res) => {
  const data = await adminService.getChatMessages(req.params.chatId);
  if (!data) return res.status(404).json({ error: 'Chat not found' });
  res.json(data);
});

/** Global purchase history only (Play/App Store). Free/daily claims are not listed here. */
router.get('/transactions', async (req, res) => {
  const limit = parseCount(req.query.limit, 200, 1000);
  res.json({ transactions: await adminService.listTransactions(limit) });
});

router.get('/verifications', async (_req, res) => {
  res.json({ users: await adminService.listVerifications() });
});

router.get('/audit-log', async (req, res) => {
  const limit = parseCount(req.query.limit, 100, 1000);
  res.json({ entries: await adminService.getAuditLog(limit) });
});

/** Without hours the ban has no end. */
router.post('/ban/:userId', async (req, res) => {
  const { hours, reason } = (req.body || {}) as { hours?: unknown; reason?: unknown };
  if (hours != null && !(typeof hours === 'number' && Number.isInteger(hours) && hours >= 1 && hours <= MAX_BAN_HOURS)) {
    return res.status(400).json({ error: `hours must be a whole number from 1 to ${MAX_BAN_HOURS}` });
  }
  const ok = await adminService.banUser(
    req.params.userId, (hours as number | undefined) ?? null, String(reason ?? '').trim().slice(0, 300),
  );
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
    String(description || 'Admin adjustment').trim().slice(0, 200),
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
