import { Router } from 'express';
import { getPublicAppConfig } from '../services/appSettingsService.js';
import { asyncHandler } from '../middleware/errors.js';

const router = Router();

/** Public app config — force-update + OTP provider (no auth). */
router.get('/version', asyncHandler(async (_req, res) => {
  res.json(await getPublicAppConfig());
}));

export default router;
