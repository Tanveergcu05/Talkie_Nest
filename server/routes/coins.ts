import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import * as coinService from '../services/coinService.js';
import * as chatService from '../services/chatService.js';
import * as matchService from '../services/matchService.js';
import { getIo } from '../sockets/io.js';

const PHOTO_COST = 50;
const router = Router();

router.get('/balance', authMiddleware, async (req, res) => {
  const wallet = await coinService.getWalletInfo(req.user!.id);
  res.json(wallet);
});

router.get('/history', authMiddleware, async (req, res) => {
  const history = await coinService.getCoinHistory(req.user!.id);
  res.json({ history });
});

router.post('/unlock-welcome', authMiddleware, async (req, res) => {
  const unlocked = await coinService.unlockWelcomeBonus(req.user!.id);
  const wallet = await coinService.getWalletInfo(req.user!.id);
  res.json({ unlocked, ...wallet });
});

router.post('/claim-welcome', authMiddleware, async (req, res) => {
  const result = await coinService.claimWelcomeBonus(req.user!.id);
  if (!result.ok) {
    return res.status(result.error?.includes('Continue') ? 403 : 400).json({
      error: result.error,
      balance: result.balance,
    });
  }
  const wallet = await coinService.getWalletInfo(req.user!.id);
  res.json({ balance: result.balance, ...wallet });
});

router.get('/daily-reward', authMiddleware, async (req, res) => {
  const status = await coinService.getDailyRewardStatus(req.user!.id);
  res.json(status);
});

router.post('/daily-reward', authMiddleware, async (req, res) => {
  const result = await coinService.claimDailyReward(req.user!.id);
  if (!result.ok) {
    return res.status(400).json({ error: result.error, balance: result.balance, streak: result.streak });
  }
  res.json(result);
});

router.post('/load', authMiddleware, async (req, res) => {
  const amount = req.body.amount || 500;
  const balance = await coinService.loadCoins(req.user!.id, amount);
  res.json({ balance, hasPurchased: true });
});

router.post('/send-image', authMiddleware, async (req, res) => {
  const { roomId, imageRef, viewOnce } = req.body;
  if (!roomId) return res.status(400).json({ error: 'roomId required' });

  const isViewOnce = !!viewOnce;
  const { ok, balance } = await coinService.deductCoins(
    req.user!.id,
    PHOTO_COST,
    isViewOnce ? 'Sent view-once photo' : 'Sent photo',
  );
  if (!ok) return res.status(402).json({ error: 'Insufficient coins', balance });

  const chat = await chatService.getChatByRoom(roomId);
  if (!chat) return res.status(404).json({ error: 'Chat not found' });

  const msg = await chatService.saveMessage(
    chat.id,
    req.user!.id,
    imageRef || 'Photo',
    'image',
    isViewOnce,
  );
  const payload = {
    id: msg.id,
    sender: 'user' as const,
    text: msg.text,
    type: msg.type,
    timestamp: msg.timestamp,
  };

  const io = getIo();
  if (io) {
    const peerId = chatService.peerIdFromChat(chat, req.user!.id);
    if (peerId) {
      const peerSid = await matchService.getSocketId(peerId);
      if (peerSid) {
        io.to(peerSid).emit('new_message', {
          ...payload,
          sender: 'matched' as const,
        });
      }
    }
  }

  res.json({ message: payload, balance });
});
export default router;
