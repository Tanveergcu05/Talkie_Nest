import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import * as chatService from '../services/chatService.js';

const router = Router();

router.post('/report', authMiddleware, async (req, res) => {
  try {
    const { reportedUserId, chatId, reason } = req.body;
    if (!reportedUserId) return res.status(400).json({ error: 'reportedUserId required' });
    await chatService.submitReport(
      req.user!.id,
      reportedUserId,
      chatId || null,
      reason || 'User reported from chat',
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Report error:', err);
    res.status(500).json({ error: 'Report failed' });
  }
});

router.post('/block', authMiddleware, async (req, res) => {
  try {
    const { blockedUserId } = req.body;
    if (!blockedUserId) return res.status(400).json({ error: 'blockedUserId required' });
    await chatService.blockUser(req.user!.id, blockedUserId);
    res.json({ ok: true });
  } catch (err) {
    console.error('Block error:', err);
    res.status(500).json({ error: 'Block failed' });
  }
});

// Legacy Gemini endpoint for backward compatibility
router.post('/respond', async (req, res) => {
  try {
    const { generateAiReply } = await import('../services/aiFallbackService.js');
    const { messages, matchedName, matchedTags } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: 'Messages array is required.' });
    }
    const text = await generateAiReply(messages, matchedName || 'TN-48291X', matchedTags || []);
    res.json({ text });
  } catch (err: any) {
    console.error('Chat respond error:', err);
    res.status(500).json({ error: 'Failed to generate response.' });
  }
});

export default router;
