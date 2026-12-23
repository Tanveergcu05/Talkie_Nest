import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { sendRouteError } from '../middleware/errors.js';
import { mediaRateLimiter } from '../middleware/rateLimit.js';
import { findMedia, saveUpload } from '../services/mediaStorage.js';
import { useMemoryStore } from '../store/memory.js';

const router = Router();

/** The file itself is the request body. The answer goes into /api/coins/send-media. */
router.post(
  '/api/media/:kind(image|video|audio)',
  authMiddleware,
  mediaRateLimiter,
  async (req, res) => {
    try {
      if (useMemoryStore) return res.status(503).json({ error: 'Uploads need the database.' });
      const kind = req.params.kind as 'image' | 'video' | 'audio';
      res.json({ mediaRef: await saveUpload(req.user!.id, req, kind) });
    } catch (err) {
      // What is left of the upload is not read, so this connection cannot be used again.
      if (!req.complete) res.set('Connection', 'close');
      sendRouteError(res, err, 'Upload failed', 500, req);
    }
  },
);

router.get('/media/:name', async (req, res) => {
  const file = await findMedia(req.params.name);
  if (!file) return res.status(404).json({ error: 'Not found' });
  res.sendFile(file.path, {
    dotfiles: 'allow',
    headers: {
      'Content-Type': file.contentType,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  }, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'Not found' });
  });
});

export default router;
