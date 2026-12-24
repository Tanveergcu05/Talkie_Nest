import { Request, Response } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { coinsRateLimiter } from '../middleware/rateLimit.js';
import { env } from '../config/env.js';
import { WELCOME_NEEDS_CONTINUE, WELCOME_NEEDS_PHONE } from '../constants/coins.js';
import { sanitizeError } from '../logging/sanitize.js';
import { validateCoinLoadAmount } from '../utils/validation.js';
import { validateMediaRef } from '../utils/mediaValidation.js';
import { verifyAdCallback } from '../services/adVerification.js';
import { isPhotoAllowed, photoModerationActive, PHOTO_REFUSED_MESSAGE } from '../services/photoModeration.js';
import { claimUpload, readAsDataUri, releaseMedia, saveDataUri } from '../services/mediaStorage.js';
import * as coinService from '../services/coinService.js';
import * as chatService from '../services/chatService.js';
import * as matchService from '../services/matchService.js';
import { getIo } from '../sockets/io.js';
import { asyncRouter } from '../utils/asyncRouter.js';

const MEDIA_COST = 50;
const router = asyncRouter();

/** Google calls this after someone watched a rewarded ad to the end. */
router.get('/ad-callback', async (req, res) => {
  try {
    const ad = await verifyAdCallback(req.originalUrl.split('?').slice(1).join('?'));
    if (!ad) return res.status(403).json({ error: 'Invalid signature' });
    if (ad.userId) await coinService.payConfirmedAd(ad.transactionId, ad.userId);
    res.json({ ok: true });
  } catch (err) {
    // Google tries again after an error.
    req.log?.error({ err: sanitizeError(err), requestId: req.id }, 'Ad callback failed');
    res.status(500).json({ error: 'Try again' });
  }
});

router.use(coinsRateLimiter);

async function handleSendMedia(req: Request, res: Response) {
  const { roomId, imageRef, mediaRef, viewOnce, mediaType } = req.body;
  const ref = String(mediaRef || imageRef || '').trim();
  if (!roomId || typeof roomId !== 'string') return res.status(400).json({ error: 'roomId required' });
  if (!ref) return res.status(400).json({ error: 'media required' });

  const kind = mediaType === 'video'
    ? 'video'
    : mediaType === 'audio'
      ? 'audio'
      : 'image';
  const uploaded = ref.startsWith('/media/');
  try {
    if (!uploaded) validateMediaRef(ref, kind);
  } catch (e: unknown) {
    return res.status(400).json({ error: e instanceof Error ? e.message : 'Invalid media' });
  }

  const isViewOnce = !!viewOnce && kind !== 'audio';
  const spendLabel = kind === 'video'
    ? (isViewOnce ? 'Sent view-once video' : 'Sent video')
    : kind === 'audio'
      ? 'Sent voice note'
      : (isViewOnce ? 'Sent view-once photo' : 'Sent photo');

  const chat = await chatService.getChatByRoom(roomId);
  if (!chat) return res.status(404).json({ error: 'Chat not found' });
  if (!chatService.isChatParticipant(chat, req.user!.id)) {
    return res.status(403).json({ error: 'Not a participant in this chat' });
  }
  const peerId = chatService.peerIdFromChat(chat, req.user!.id);
  if (peerId && await chatService.isBlockedEitherWay(req.user!.id, peerId)) {
    return res.status(403).json({ error: 'You cannot message this user' });
  }

  if (kind === 'image' && photoModerationActive() && !await isPhotoAllowed(await readAsDataUri(ref) ?? '')) {
    return res.status(400).json({ error: PHOTO_REFUSED_MESSAGE });
  }

  let stored: string;
  try {
    stored = uploaded ? ref : await saveDataUri(req.user!.id, ref, kind);
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid media' });
  }
  if (stored.startsWith('/media/') && !await claimUpload(req.user!.id, stored, kind)) {
    return res.status(400).json({ error: 'This file is no longer available. Please send it again.' });
  }

  const { ok, balance } = await coinService.deductCoins(req.user!.id, MEDIA_COST, spendLabel);
  if (!ok) await releaseMedia(stored);
  if (!ok) return res.status(402).json({ error: 'Insufficient coins', balance });

  const contentType = kind;

  let msg: Awaited<ReturnType<typeof chatService.saveMessage>>;
  try {
    msg = await chatService.saveMessage(chat.id, req.user!.id, stored, contentType, isViewOnce);
  } catch (err) {
    await releaseMedia(stored);
    // E.g. the chat timed out between the check and the save: do not keep the coins.
    req.log?.error({ err: sanitizeError(err), requestId: req.id }, 'Media send failed, refunding');
    const refunded = await coinService.refundCoins(req.user!.id, MEDIA_COST, `Refund: ${spendLabel}`);
    return res.status(500).json({ error: 'Could not send. Your coins were returned.', balance: refunded });
  }
  const payload = {
    id: msg.id,
    sender: 'user' as const,
    text: msg.text,
    type: msg.type,
    mediaType: msg.mediaType,
    timestamp: msg.timestamp,
    roomId: chat.room_id,
  };

  const io = getIo();
  if (io) {
    if (peerId) {
      const peerRoom = matchService.userRoom(peerId);
      if (await matchService.isUserConnected(peerId)) {
        const forPeer = { ...payload, sender: 'matched' as const };
        io.to(peerRoom).emit('new_message', forPeer);
        const preview = kind === 'video' ? '🎬 Video' : kind === 'audio' ? '🎤 Voice message' : '📷 Photo';
        const { getUserRowById } = await import('../services/authService.js');
        const sender = await getUserRowById(req.user!.id);
        io.to(peerRoom).emit('inbox_message', {
          roomId: chat.room_id,
          chatId: chat.id,
          fromUserId: req.user!.id,
          fromName: sender?.display_name || 'Someone',
          fromGender: sender?.gender || undefined,
          fromAge: sender?.age || undefined,
          preview: isViewOnce ? '👁️ View once' : preview,
          message: forPeer,
        });
      }
    }
  }

  res.json({ message: payload, balance });
}

router.get('/balance', authMiddleware, async (req, res) => {
  res.json(await coinService.getWalletInfo(req.user!.id));
});

router.get('/history', authMiddleware, async (req, res) => {
  res.json({ history: await coinService.getCoinHistory(req.user!.id) });
});

/** Only reports the state: pressing Continue in a chat unlocks the bonus (socket event "decision"). */
router.post('/unlock-welcome', authMiddleware, async (req, res) => {
  const wallet = await coinService.getWalletInfo(req.user!.id);
  res.json({ unlocked: wallet.welcomeBonusUnlocked, ...wallet });
});

router.post('/claim-welcome', authMiddleware, async (req, res) => {
  const result = await coinService.claimWelcomeBonus(req.user!.id);
  if (!result.ok) {
    return res.status(result.error === WELCOME_NEEDS_CONTINUE || result.error === WELCOME_NEEDS_PHONE ? 403 : 400).json({
      error: result.error,
      balance: result.balance,
    });
  }
  const wallet = await coinService.getWalletInfo(req.user!.id);
  res.json({ balance: result.balance, ...wallet });
});

router.get('/daily-reward', authMiddleware, async (req, res) => {
  res.json(await coinService.getDailyRewardStatus(req.user!.id));
});

router.post('/daily-reward', authMiddleware, async (req, res) => {
  const result = await coinService.claimDailyReward(req.user!.id);
  if (!result.ok) {
    return res.status(400).json({ error: result.error, balance: result.balance, streak: result.streak });
  }
  res.json(result);
});

router.get('/ad-reward', authMiddleware, async (req, res) => {
  res.json(await coinService.getAdRewardStatus(req.user!.id));
});

/** Test servers only: the live server pays when Google confirms the ad (/ad-callback). */
router.post('/ad-reward', authMiddleware, async (req, res) => {
  if (env.nodeEnv === 'production') {
    return res.status(403).json({ error: 'Please update the app to earn coins from ads.' });
  }
  const result = await coinService.claimAdReward(req.user!.id);
  if (!result.ok) {
    return res.status(400).json({
      error: result.error,
      balance: result.balance,
      remainingToday: result.remainingToday ?? 0,
    });
  }
  res.json(result);
});

router.post('/load', authMiddleware, async (req, res) => {
  if (env.nodeEnv === 'production') {
    return res.status(403).json({
      error: 'Coin purchases are not available on this server. Use the in-app store with verified payment.',
    });
  }
  const parsed = validateCoinLoadAmount(req.body?.amount);
  if (parsed.ok === false) return res.status(400).json({ error: parsed.error });
  const balance = await coinService.loadCoins(req.user!.id, parsed.amount);
  res.json({ balance, hasPurchased: true });
});

router.post('/verify-purchase', authMiddleware, async (req, res) => {
  const productId = String(req.body?.productId ?? '').trim();
  const purchaseToken = String(req.body?.purchaseToken ?? '').trim();
  const platform = req.body?.platform === 'ios' ? 'ios' : 'android';
  const orderId = req.body?.orderId ? String(req.body.orderId).trim() : undefined;

  if (!productId) return res.status(400).json({ error: 'productId required' });
  if (!purchaseToken) return res.status(400).json({ error: 'purchaseToken required' });

  try {
    const result = await coinService.verifyAndCreditPurchase({
      userId: req.user!.id,
      productId,
      purchaseToken,
      platform,
      orderId,
    });
    res.json(result);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Purchase verification failed';
    const status = message.includes('Unknown product') || message.includes('required') ? 400 : 402;
    res.status(status).json({ error: message });
  }
});

router.post('/send-image', authMiddleware, handleSendMedia);
router.post('/send-media', authMiddleware, handleSendMedia);

export default router;
