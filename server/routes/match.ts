import { getIo } from '../sockets/io.js';
import { deliverMatch } from '../sockets/matchDelivery.js';
import { authMiddleware } from '../middleware/auth.js';
import { sendRouteError } from '../middleware/errors.js';
import * as chatRequestService from '../services/chatRequestService.js';
import { isUuid } from '../utils/ids.js';
import * as matchService from '../services/matchService.js';
import * as chatService from '../services/chatService.js';
import * as coinService from '../services/coinService.js';
import { getUserRowByTalkieId } from '../services/authService.js';
import { asyncRouter } from '../utils/asyncRouter.js';

const router = asyncRouter();
const ID_SEARCH_COST = 100;

router.get('/online-count', async (_req, res) => {
  const count = await matchService.getOnlineCount();
  const freeIds = await matchService.getFreeUserIds();
  res.json({ count, freeCount: freeIds.length });
});

/**
 * Retired: it handed out names and Talkie IDs of everyone online.
 * Older app builds still call it, so answer with an empty list.
 */
router.get('/online-preview', authMiddleware, (_req, res) => {
  res.json({ users: [], count: 0 });
});

/** Find any registered user by User / Talkie ID (costs coins; charged only when found). */
router.post('/lookup', authMiddleware, async (req, res) => {
  try {
    const raw = String(req.body?.talkieId || '').trim();
    if (!raw || raw.length < 3) {
      return res.status(400).json({ error: 'Enter a Talkie ID (at least 3 characters)' });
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
    if (!row) return res.status(404).json({ error: 'No user found with that Talkie ID' });
    if (row.id === req.user!.id) {
      return res.status(400).json({ error: 'That is your own Talkie ID' });
    }
    if (await chatService.isBlockedEitherWay(req.user!.id, row.id)) {
      return res.status(403).json({ error: 'Messaging is blocked with this user', blocked: true });
    }

    const spent = await coinService.deductCoins(
      req.user!.id,
      ID_SEARCH_COST,
      'Search by Talkie ID',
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

/** Retired: this free lookup bypassed the paid POST /lookup. */
router.get('/lookup/:talkieId', authMiddleware, (_req, res) => {
  res.status(410).json({ error: 'Please update TalkieNest to search by Talkie ID' });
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
    // Polling keeps users without a socket online while they search.
    if (!(await matchService.isUserConnected(userId))) await matchService.setUserOnline(userId);
    const result = await matchService.getMatchResult(userId) ?? await matchService.joinQueue(userId);
    if (result) {
      const io = getIo();
      // The caller gets the match in this response; only the other person needs the event.
      if (io) await deliverMatch(io, userId, result, { notifyCaller: false });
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
    const io = getIo();
    if (io) await deliverMatch(io, req.user!.id, result, { notifyCaller: false });
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'AI fallback failed', 500, req);
  }
});

/** Legacy single-user presence. Kept for older app builds — newer builds use POST /presence. */
router.get('/user-status/:userId', authMiddleware, async (req, res) => {
  const online = await matchService.isUserOnline(req.params.userId);
  res.json({ online });
});

/**
 * Batch presence: body { ids: string[] } (max 100) -> { online: { [id]: boolean } }.
 * Replaces N GET /user-status/:id calls when the chat list refreshes.
 */
router.post('/presence', authMiddleware, async (req, res) => {
  const ids = matchService.normalizePresenceIds(req.body?.ids);
  if (!ids) {
    return res.status(400).json({
      error: `ids must be an array of at most ${matchService.PRESENCE_BATCH_MAX} user ids`,
    });
  }
  try {
    const online = await matchService.getOnlineMap(ids);
    res.json({ online });
  } catch (err) {
    sendRouteError(res, err, 'Failed to load online status', 500, req);
  }
});

/** Opens the Safe Zone chat that both people already share. Anyone else must send a request. */
router.post('/reconnect/:peerId', authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    const peerId = req.params.peerId;
    if (!isUuid(peerId)) return res.status(404).json({ error: 'User not found' });
    if (await chatService.isBlockedEitherWay(userId, peerId)) {
      return res.status(403).json({ error: 'Messaging is blocked with this user', blocked: true });
    }
    const peer = await chatService.buildPeerProfile(peerId);
    if (!peer) return res.status(404).json({ error: 'User not found' });
    const opened = await matchService.findLockedRoomWithPeer(userId, peerId);
    if (!opened) {
      return res.status(409).json({ error: 'Send a chat request first.', needsRequest: true });
    }
    res.json({
      ...opened,
      mode: 'p2p',
      peer,
      peerOnline: await matchService.isUserOnline(peerId),
      reopened: true,
    });
  } catch (err) {
    sendRouteError(res, err, 'Reconnect failed', 500, req);
  }
});

router.get('/requests', authMiddleware, async (req, res) => {
  try {
    res.json({ requests: await chatRequestService.listChatRequests(req.user!.id) });
  } catch (err) {
    sendRouteError(res, err, 'Could not load chat requests', 500, req);
  }
});

router.post('/requests', authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    const { peerId } = req.body ?? {};
    if (!isUuid(peerId) || peerId === userId) return res.status(404).json({ error: 'User not found' });
    if (await chatService.isBlockedEitherWay(userId, peerId)) {
      return res.status(403).json({ error: 'Messaging is blocked with this user', blocked: true });
    }
    const result = await chatRequestService.sendChatRequest(userId, peerId);
    if (!result) return res.status(404).json({ error: 'User not found' });
    res.json(result);
  } catch (err) {
    if (err instanceof chatRequestService.TooManyRequestsError) {
      return res.status(429).json({ error: err.message });
    }
    sendRouteError(res, err, 'Could not send the request', 500, req);
  }
});

router.post('/requests/:requestId/respond', authMiddleware, async (req, res) => {
  try {
    const { requestId } = req.params;
    const result = isUuid(requestId)
      ? await chatRequestService.respondToChatRequest(req.user!.id, requestId, req.body?.accept === true)
      : null;
    if (!result) return res.status(404).json({ error: 'This request was not found.' });
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Could not answer the request', 500, req);
  }
});

export default router;
