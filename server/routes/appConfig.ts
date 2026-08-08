import { Router } from 'express';
import { getPublicAppConfig } from '../services/appSettingsService.js';

const router = Router();

/** Public app config — force-update + OTP provider (no auth). */
router.get('/version', async (_req, res) => {
  res.json(await getPublicAppConfig());
});

export default router;
