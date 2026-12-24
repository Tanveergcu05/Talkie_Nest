import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { authMiddleware } from '../middleware/auth.js';
import { sendRouteError } from '../middleware/errors.js';
import { mediaRateLimiter } from '../middleware/rateLimit.js';
import { findMedia, openMedia, saveUpload } from '../services/mediaStorage.js';
import { useMemoryStore } from '../store/memory.js';
import { asyncRouter } from '../utils/asyncRouter.js';

const router = asyncRouter();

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
  const found = await findMedia(req.params.name);
  const file = found && await openMedia(found.path).catch(() => null);
  if (!found || !file) return res.status(404).json({ error: 'Not found' });
  res.set({
    'Content-Type': found.contentType,
    'Cache-Control': 'private, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
    'Accept-Ranges': 'bytes',
    // A name always means the same content.
    ETag: `"${req.params.name}"`,
  });
  if (req.fresh) {
    await file.close();
    return res.status(304).end();
  }

  let [start, end] = [0, file.size - 1];
  const ranges = req.range(file.size, { combine: true });
  if (ranges === -1) {
    await file.close();
    return res.status(416).set('Content-Range', `bytes */${file.size}`).end();
  }
  if (Array.isArray(ranges) && ranges.type === 'bytes' && ranges.length === 1) {
    ({ start, end } = ranges[0]);
    res.status(206).set('Content-Range', `bytes ${start}-${end}/${file.size}`);
  }
  res.set('Content-Length', String(end - start + 1));
  if (req.method === 'HEAD') {
    await file.close();
    return res.end();
  }
  // Fails when the phone stops listening.
  await pipeline(Readable.from(file.read(start, end)), res)
    .catch(() => res.destroy())
    .finally(() => file.close());
});

export default router;
