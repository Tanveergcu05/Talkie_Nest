import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { adminRateLimiter } from '../middleware/rateLimit.js';
import { secureCompareSecret } from '../utils/secureCompare.js';
import * as adminService from '../services/adminService.js';
import {
  getAdminAppConfig,
  updateRuntimeSettings,
  type AppRuntimeSettings,
} from '../services/appSettingsService.js';

const router = Router();
const ADMIN_COOKIE = 'tn_admin';

function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    if (trimmed.slice(0, eq) === name) {
      return decodeURIComponent(trimmed.slice(eq + 1));
    }
  }
  return undefined;
}

function adminGuard(req: Request, res: Response, next: NextFunction) {
  const headerKey = req.headers['x-admin-key'];
  if (typeof headerKey === 'string' && secureCompareSecret(headerKey, env.adminKey)) {
    return next();
  }
  const session = readCookie(req, ADMIN_COOKIE);
  if (session) {
    try {
      const payload = jwt.verify(session, env.jwtSecret, { algorithms: ['HS256'] }) as { role?: string };
      if (payload.role === 'admin') return next();
    } catch {
      /* fall through */
    }
  }
  return res.status(401).json({ error: 'Admin key required' });
}

function parseBool(val: unknown): boolean | undefined {
  if (val === 'true' || val === '1') return true;
  if (val === 'false' || val === '0') return false;
  return undefined;
}

router.post('/login', adminRateLimiter, (req, res) => {
  const key = String(req.body?.key || '');
  if (!secureCompareSecret(key, env.adminKey)) {
    return res.status(401).json({ error: 'Invalid admin key' });
  }
  const token = jwt.sign({ role: 'admin' }, env.jwtSecret, { expiresIn: '8h', algorithm: 'HS256' });
  res.cookie(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.nodeEnv === 'production',
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  });
  res.json({ ok: true });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(ADMIN_COOKIE, { path: '/' });
  res.json({ ok: true });
});

router.use(adminGuard);
router.use(adminRateLimiter);

router.get('/stats', async (_req, res) => {
  res.json(await adminService.getStats());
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
    const msg = err instanceof Error ? err.message : 'Could not update settings';
    res.status(400).json({ error: msg });
  }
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

router.get('/users/:userId/coin-overview', async (req, res) => {
  const overview = await adminService.getUserCoinOverview(req.params.userId);
  if (!overview) return res.status(404).json({ error: 'User not found' });
  res.json(overview);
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

/** 24h ban from reports (user sees report-related restriction message). */
router.post('/ban-reports/:userId', async (req, res) => {
  const ok = await adminService.banUserForReports(req.params.userId);
  if (!ok) return res.status(404).json({ error: 'User not found' });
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
