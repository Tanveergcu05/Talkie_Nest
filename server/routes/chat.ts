import { authMiddleware } from '../middleware/auth.js';
import { chatRespondRateLimiter, reportRateLimiter } from '../middleware/rateLimit.js';
import { env } from '../config/env.js';
import { sendRouteError } from '../middleware/errors.js';
import { validateReportReason } from '../utils/validation.js';
import * as chatService from '../services/chatService.js';
import { asyncRouter } from '../utils/asyncRouter.js';

const router = asyncRouter();

router.post('/report', authMiddleware, reportRateLimiter, async (req, res) => {
  try {
    const { reportedUserId, chatId } = req.body;
    if (!reportedUserId || typeof reportedUserId !== 'string') {
      return res.status(400).json({ error: 'reportedUserId required' });
    }
    if (reportedUserId === req.user!.id) {
      return res.status(400).json({ error: 'You cannot report yourself' });
    }
    const reason = validateReportReason(req.body.reason);
    await chatService.submitReport(
      req.user!.id,
      reportedUserId,
      typeof chatId === 'string' ? chatId : null,
      reason,
    );
    res.json({ ok: true });
  } catch (err) {
    sendRouteError(res, err, 'Report failed');
  }
});

router.post('/block', authMiddleware, reportRateLimiter, async (req, res) => {
  try {
    const { blockedUserId } = req.body;
    if (!blockedUserId || typeof blockedUserId !== 'string') {
      return res.status(400).json({ error: 'blockedUserId required' });
    }
    if (blockedUserId === req.user!.id) {
      return res.status(400).json({ error: 'You cannot block yourself' });
    }
    await chatService.blockUser(req.user!.id, blockedUserId);
    res.json({ ok: true });
  } catch (err) {
    sendRouteError(res, err, 'Block failed');
  }
});

router.post('/unblock', authMiddleware, reportRateLimiter, async (req, res) => {
  try {
    const { blockedUserId } = req.body;
    if (!blockedUserId || typeof blockedUserId !== 'string') {
      return res.status(400).json({ error: 'blockedUserId required' });
    }
    if (blockedUserId === req.user!.id) {
      return res.status(400).json({ error: 'You cannot unblock yourself' });
    }
    await chatService.unblockUser(req.user!.id, blockedUserId);
    res.json({ ok: true });
  } catch (err) {
    sendRouteError(res, err, 'Unblock failed');
  }
});

router.get('/blocked', authMiddleware, async (req, res) => {
  try {
    const blockedUserIds = await chatService.getBlockedIds(req.user!.id);
    res.json({ blockedUserIds });
  } catch (err) {
    sendRouteError(res, err, 'Could not load blocked users');
  }
});

router.get('/blocked/:peerId', authMiddleware, async (req, res) => {
  try {
    const peerId = req.params.peerId;
    if (!peerId) return res.status(400).json({ error: 'peerId required' });
    const blockedByMe = await chatService.hasBlocked(req.user!.id, peerId);
    const blockedEitherWay = blockedByMe || await chatService.hasBlocked(peerId, req.user!.id);
    res.json({ blockedByMe, blockedEitherWay });
  } catch (err) {
    sendRouteError(res, err, 'Could not check block status');
  }
});

router.post('/respond', authMiddleware, chatRespondRateLimiter, async (req, res) => {
  if (env.nodeEnv === 'production') {
    return res.status(404).json({ error: 'Not found' });
  }
  try {
    const { generateAiReply } = await import('../services/aiFallbackService.js');
    const { messages, matchedName, matchedTags, matchedGender, matchedStyle, matchedCity } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }
    if (messages.length > 50) {
      return res.status(400).json({ error: 'Too many messages in context.' });
    }
    const name = typeof matchedName === 'string' && matchedName.trim() ? matchedName.trim() : 'Ayesha';
    const tags = Array.isArray(matchedTags) ? matchedTags : [];
    const text = await generateAiReply(
      messages,
      name,
      tags,
      {
        name,
        gender: typeof matchedGender === 'string' ? matchedGender : undefined,
        interests: tags,
        style: typeof matchedStyle === 'string' ? matchedStyle : undefined,
        cityHint: typeof matchedCity === 'string' ? matchedCity : undefined,
      },
    );
    res.json({ text });
  } catch (err) {
    sendRouteError(res, err, 'Failed to generate response.');
  }
});

export default router;
