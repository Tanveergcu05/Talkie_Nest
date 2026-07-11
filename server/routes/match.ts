import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import * as matchService from '../services/matchService.js';
import * as chatService from '../services/chatService.js';
const router = Router();

router.get('/online-count', async (_req, res) => {
  const count = await matchService.getOnlineCount();
  const freeIds = await matchService.getFreeUserIds();
  res.json({ count, freeCount: freeIds.length });
});


router.post('/join', authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    if (await chatService.isUserFlagged(userId)) {
      return res.status(403).json({
        error: 'Your account is restricted due to reports from other users. Contact support if you think this is a mistake.',
        restricted: true,
      });
    }
    // Peer may have already created the match — deliver pending result
    const pending = await matchService.getMatchResult(userId);
    if (pending && pending.mode === 'p2p') {
      return res.json(pending);
    }

    const socketId = req.body.socketId || 'http-poll';
    const result = await matchService.joinQueue(userId, socketId);
    if (result && result.mode === 'p2p') {
      return res.json(result);
    }
    res.json({ status: 'waiting' });
  } catch (err) {
    console.error('Match join error:', err);
    res.status(500).json({ error: 'Failed to join queue' });
  }
});


router.post('/cancel', authMiddleware, async (req, res) => {
  await matchService.leaveQueue(req.user!.id);
  res.json({ ok: true });
});

router.post('/ai-fallback', authMiddleware, async (req, res) => {
  try {
    const result = await matchService.tryAiFallback(req.user!.id);
    if (!result) return res.status(404).json({ error: 'AI fallback disabled' });
    res.json(result);
  } catch (err) {
    console.error('AI fallback error:', err);
    res.status(500).json({ error: 'AI fallback failed' });
  }
});

router.get('/user-status/:userId', authMiddleware, async (req, res) => {
  const online = await matchService.isUserOnline(req.params.userId);
  res.json({ online });
});

router.post('/reconnect/:peerId', authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    const peerId = req.params.peerId;
    const opened = await matchService.openChatWithPeer(userId, peerId);
    if (!opened) {
      return res.status(404).json({ error: 'User not found' });
    }
    const peer = await chatService.buildPeerProfile(peerId);
    if (!peer) return res.status(404).json({ error: 'User not found' });
    const online = await matchService.isUserOnline(peerId);
    res.json({
      roomId: opened.roomId,
      chatId: opened.chatId,
      mode: 'p2p',
      peer,
      peerOnline: online,
      reopened: !opened.created,
    });
  } catch (err) {
    console.error('Reconnect error:', err);
    res.status(500).json({ error: 'Reconnect failed' });
  }
});

export default router;
