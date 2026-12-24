import { Router } from 'express';
import { env } from '../config/env.js';
import { getPublicAppConfig } from '../services/appSettingsService.js';

const router = Router();

/** Public app config — force-update + OTP provider (no auth). */
router.get('/version', async (_req, res) => {
  const config = await getPublicAppConfig();
  res.json(env.testPublicUrl ? { ...config, testPublicUrl: env.testPublicUrl } : config);
});

export default router;
