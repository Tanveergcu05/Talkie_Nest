import { env } from '../config/env.js';
import { getPublicAppConfig } from '../services/appSettingsService.js';
import { asyncRouter } from '../utils/asyncRouter.js';

const router = asyncRouter();

/** Public app config — force-update + OTP provider (no auth). */
router.get('/version', async (_req, res) => {
  const config = await getPublicAppConfig();
  res.json(env.testPublicUrl ? { ...config, testPublicUrl: env.testPublicUrl } : config);
});

export default router;
