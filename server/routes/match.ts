import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { sendRouteError } from '../middleware/errors.js';
import * as matchService from '../services/matchService.js';
import * as chatService from '../services/chatService.js';
import * as coinService from '../services/coinService.js';
import { getUserRowByTalkieId } from '../services/authService.js';

const router = Router();
const ID_SEARCH_COST = 100;

router.get('/online-count', async (_req, res) => {
  const count = await matchService.getOnlineCount();
  const freeIds = await matchService.getFreeUserIds();
  res.json({ count, freeCount: freeIds.length });
});

/** Live online users for searching screen (max 20), labeled boy/girl. */
router.get('/online-preview', authMiddleware, async (req, res) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit || '20'), 10) || 20, 20);
    const users = await matchService.getOnlinePreview(req.user!.id, limit);
    res.json({ users, count: users.length });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load online users', 500, req);
  }
});

/** Find any registered user by User / Talkie ID (costs coins; charged only when found). */
router.post('/lookup', authMiddleware, async (req, res) => {
  try {
    const raw = String(req.body?.talkieId || '').trim();
    if (!raw || raw.length < 3) {
      return res.status(400).json({ error: 'Enter a User ID (at least 3 characters)' });
    }

    const balance = await coinService.getBalance(req.user!.id);
    if (balance < ID_SEARCH_COST) {
      return res.status(402).json({
        error: `Need ${ID_SEARCH_COST} coins to search by ID`,
        balance,
        needCoins: true,
        cost: ID_SEARCH_COST,
      });
    }

    const row = await getUserRowByTalkieId(raw);
    if (!row) return res.status(404).json({ error: 'No user found with that User ID' });
    if (row.id === req.user!.id) {
      return res.status(400).json({ error: 'That is your own User ID' });
    }
    if (await chatService.isBlockedEitherWay(req.user!.id, row.id)) {
      return res.status(403).json({ error: 'Messaging is blocked with this user', blocked: true });
    }

    const spent = await coinService.deductCoins(
      req.user!.id,
      ID_SEARCH_COST,
      'Search by User ID',
    );
    if (!spent.ok) {
      return res.status(402).json({
        error: `Need ${ID_SEARCH_COST} coins to search by ID`,
        balance: spent.balance,
        needCoins: true,
        cost: ID_SEARCH_COST,
      });
    }

    const online = await matchService.isUserOnline(row.id);
    res.json({
      balance: spent.balance,
      cost: ID_SEARCH_COST,
      user: {
        id: row.id,
        userId: row.user_id,
        displayName: row.display_name,
        age: row.age || 18,
        gender: row.gender || 'Non-binary',
        interests: Array.isArray(row.interests) ? row.interests : [],
        isVerified: !!(row as { is_verified?: boolean }).is_verified,
        avatarUri: (row as { avatar_uri?: string | null }).avatar_uri || undefined,
        online,
      },
    });
  } catch (err) {
    sendRouteError(res, err, 'Lookup failed', 500, req);
  }
});

/** @deprecated Prefer POST /lookup (paid). Same coin cost so older clients cannot enumerate for free. */
router.get('/lookup/:talkieId', authMiddleware, async (req, res) => {
  try {
    const raw = decodeURIComponent(req.params.talkieId || '').trim();
    if (!raw || raw.length < 3) {
      return res.status(400).json({ error: 'Enter a User ID (at least 3 characters)' });
    }

    const balance = await coinService.getBalance(req.user!.id);
    if (balance < ID_SEARCH_COST) {
      return res.status(402).json({
        error: `Need ${ID_SEARCH_COST} coins to search by ID`,
        balance,
        needCoins: true,
        cost: ID_SEARCH_COST,
      });
    }

    const row = await getUserRowByTalkieId(raw);
    if (!row) return res.status(404).json({ error: 'No user found with that User ID' });
    if (row.id === req.user!.id) {
      return res.status(400).json({ error: 'That is your own User ID' });
    }
    if (await chatService.isBlockedEitherWay(req.user!.id, row.id)) {
      return res.status(403).json({ error: 'Messaging is blocked with this user', blocked: true });
    }

    const spent = await coinService.deductCoins(
      req.user!.id,
      ID_SEARCH_COST,
      'Search by User ID',
    );
    if (!spent.ok) {
      return res.status(402).json({
        error: `Need ${ID_SEARCH_COST} coins to search by ID`,
        balance: spent.balance,
        needCoins: true,
        cost: ID_SEARCH_COST,
      });
    }

    const online = await matchService.isUserOnline(row.id);
    res.json({
      balance: spent.balance,
      cost: ID_SEARCH_COST,
      user: {
        id: row.id,
        userId: row.user_id,
        displayName: row.display_name,
        age: row.age || 18,
        gender: row.gender || 'Non-binary',
        interests: Array.isArray(row.interests) ? row.interests : [],
        isVerified: !!(row as { is_verified?: boolean }).is_verified,
        avatarUri: (row as { avatar_uri?: string | null }).avatar_uri || undefined,
        online,
      },
    });
  } catch (err) {
    sendRouteError(res, err, 'Lookup failed', 500, req);
  }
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
    const pending = await matchService.getMatchResult(userId);
    if (pending && (pending.mode === 'p2p' || pending.mode === 'ai_test')) {
      return res.json(pending);
    }

    const socketId = req.body.socketId || 'http-poll';
    const result = await matchService.joinQueue(userId, socketId);
    if (result && (result.mode === 'p2p' || result.mode === 'ai_test')) {
      return res.json(result);
    }
    res.json({ status: 'waiting' });
  } catch (err) {
    sendRouteError(res, err, 'Failed to join queue', 500, req);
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
    sendRouteError(res, err, 'AI fallback failed', 500, req);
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
    if (await chatService.isBlockedEitherWay(userId, peerId)) {
      return res.status(403).json({ error: 'Messaging is blocked with this user', blocked: true });
    }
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
    sendRouteError(res, err, 'Reconnect failed', 500, req);
  }
});

export default router;
