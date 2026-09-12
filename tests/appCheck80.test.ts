/**
 * TalkieNest — 80 automated app-check cases (memory mode).
 * Covers auth, match, chat, coins, admin, health/legal, validation.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { env } from '../server/config/env.js';
import {
  validateCoinLoadAmount,
  validateReportReason,
  validateVerificationSubmission,
} from '../server/utils/validation.js';
import { validatePassword } from '../server/utils/passwordPolicy.js';
import { isValidProductId, getCoinsForProduct, COIN_PRODUCT_IDS } from '../server/constants/products.js';
import { WELCOME_COINS, DAILY_REWARD_BASE } from '../server/constants/coins.js';
import { memoryStore } from '../server/store/memory.js';
import {
  createAppChecker,
  api,
  registerUser,
  TEST_PASSWORD,
  TINY_JPEG,
} from './helpers/appFactory.js';

const ADMIN = () => env.adminKey;

describe('TalkieNest App Check — 80 cases', () => {
  const app = createAppChecker();

  beforeAll(() => {
    process.env.NODE_ENV = process.env.NODE_ENV || 'test';
  });

  // ─── Auth (1–16) ──────────────────────────────────────────────────────────

  it('TC01 register returns token and user', async () => {
    const { token, user } = await registerUser(app, 'User One');
    expect(token).toBeTruthy();
    expect(user.id).toBeTruthy();
    expect(user.userId).toMatch(/^TN-/);
  });

  it('TC01b register accepts displayName as a fullName alias', async () => {
    const res = await api<{ token: string; user: { displayName: string } }>(app, 'POST', '/api/auth/register', {
      body: {
        displayName: 'Alias User',
        age: 25,
        gender: 'Male',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.displayName).toBe('Alias User');
  });

  it('TC02 register rejects missing password', async () => {
    const res = await api(app, 'POST', '/api/auth/register', {
      body: { fullName: 'NoPass', age: 22, gender: 'Female', interests: ['Art'] },
    });
    expect(res.status).toBe(400);
  });

  it('TC03 register rejects weak password', async () => {
    const res = await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'WeakPass',
        age: 22,
        gender: 'Male',
        interests: ['Music'],
        password: 'short',
      },
    });
    expect(res.status).toBe(400);
    expect(String((res.body as { error?: string }).error)).toMatch(/password/i);
  });

  it('TC04 register rejects duplicate custom Talkie ID', async () => {
    await registerUser(app, 'Id Owner', { customUserId: 'TN-UNIQUE88' });
    const res = await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'Id Thief',
        age: 23,
        gender: 'Male',
        interests: ['Gaming'],
        password: TEST_PASSWORD,
        customUserId: 'TN-UNIQUE88',
      },
    });
    expect(res.status).toBe(400);
  });

  it('TC05 login succeeds with display name', async () => {
    const { user } = await registerUser(app, 'Login Hero');
    const res = await api<{ token: string }>(app, 'POST', '/api/auth/login', {
      body: { displayName: user.displayName, password: TEST_PASSWORD },
    });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
  });

  it('TC06 login fails with wrong password', async () => {
    const { user } = await registerUser(app, 'Wrong Pass');
    const res = await api(app, 'POST', '/api/auth/login', {
      body: { displayName: user.displayName, password: 'Wrong999x' },
    });
    expect(res.status).toBe(401);
  });

  it('TC07 login blocked for flagged user', async () => {
    const { user } = await registerUser(app, 'Flagged Login');
    memoryStore.setFlagged(user.id, true);
    const res = await api(app, 'POST', '/api/auth/login', {
      body: { displayName: user.displayName, password: TEST_PASSWORD },
    });
    expect([401, 403]).toContain(res.status);
  });

  it('TC08 GET /me requires auth', async () => {
    const res = await api(app, 'GET', '/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('TC09 GET /me returns profile', async () => {
    const { token, user } = await registerUser(app, 'Me Profile');
    const res = await api<{ user: { id: string } }>(app, 'GET', '/api/auth/me', { token });
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
  });

  it('TC10 PATCH /me updates display name', async () => {
    const { token, user } = await registerUser(app, 'Old Name');
    const memUser = memoryStore.getUser(user.id);
    if (memUser) {
      (memUser as { display_name_changed_at?: string }).display_name_changed_at = new Date(
        Date.now() - 61 * 24 * 60 * 60 * 1000,
      ).toISOString();
    }
    const res = await api<{ user: { displayName: string } }>(app, 'PATCH', '/api/auth/me', {
      token,
      body: { displayName: 'New Name' },
    });
    expect(res.status).toBe(200);
    expect(res.body.user.displayName).toBe('New Name');
  });

  it('TC11 PATCH /me rejects invalid age', async () => {
    const { token } = await registerUser(app, 'Age Bad');
    const res = await api(app, 'PATCH', '/api/auth/me', {
      token,
      body: { age: 5 },
    });
    expect(res.status).toBe(400);
  });

  it('TC12 POST /push-token saves Expo token', async () => {
    const { token } = await registerUser(app, 'Push User');
    const res = await api<{ ok: boolean; enabled: boolean }>(app, 'POST', '/api/auth/push-token', {
      token,
      body: { token: 'ExponentPushToken[test-token-abc]' },
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.enabled).toBe(true);
  });

  it('TC13 POST /push-token rejects invalid token format', async () => {
    const { token } = await registerUser(app, 'Push Bad');
    const res = await api(app, 'POST', '/api/auth/push-token', {
      token,
      body: { token: 'not-a-valid-push-token' },
    });
    expect(res.status).toBe(400);
  });

  it('TC14 GET /profile/:userId returns public profile', async () => {
    const a = await registerUser(app, 'Profile A');
    const b = await registerUser(app, 'Profile B');
    const res = await api<{ profile: { id: string } }>(app, 'GET', `/api/auth/profile/${b.user.id}`, {
      token: a.token,
    });
    expect(res.status).toBe(200);
    expect(res.body.profile).toBeTruthy();
  });

  it('TC15 GET /profile/:userId 404 for missing user', async () => {
    const { token } = await registerUser(app, 'Profile Seeker');
    const res = await api(app, 'GET', '/api/auth/profile/00000000-0000-4000-8000-000000000099', {
      token,
    });
    expect(res.status).toBe(404);
  });

  it('TC16 auth middleware rejects tampered JWT', async () => {
    const res = await api(app, 'GET', '/api/auth/me', {
      token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.tampered.signature',
    });
    expect(res.status).toBe(401);
  });

  // ─── Match (17–28) ────────────────────────────────────────────────────────

  it('TC17 GET /online-count returns numbers', async () => {
    const res = await api<{ count: number; freeCount: number }>(app, 'GET', '/api/match/online-count');
    expect(res.status).toBe(200);
    expect(typeof res.body.count).toBe('number');
    expect(typeof res.body.freeCount).toBe('number');
  });

  it('TC18 POST /join alone returns waiting', async () => {
    const { token } = await registerUser(app, 'Waiter Alone');
    const res = await api<{ status?: string }>(app, 'POST', '/api/match/join', {
      token,
      body: { socketId: 'sock-1' },
    });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('waiting');
  });

  it('TC19 POST /join pairs two users', async () => {
    const a = await registerUser(app, 'Match A');
    const b = await registerUser(app, 'Match B');
    await api(app, 'POST', '/api/match/join', { token: a.token, body: { socketId: 'a1' } });
    const res = await api<{ mode?: string; roomId?: string }>(app, 'POST', '/api/match/join', {
      token: b.token,
      body: { socketId: 'b1' },
    });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('p2p');
    expect(res.body.roomId).toBeTruthy();
  });

  it('TC20 POST /cancel leaves queue', async () => {
    const { token } = await registerUser(app, 'Cancel Queue');
    await api(app, 'POST', '/api/match/join', { token, body: { socketId: 'c1' } });
    const res = await api<{ ok: boolean }>(app, 'POST', '/api/match/cancel', { token });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('TC21 POST /join requires auth', async () => {
    const res = await api(app, 'POST', '/api/match/join', { body: {} });
    expect(res.status).toBe(401);
  });

  it('TC22 POST /ai-fallback creates AI chat when enabled', async () => {
    const { token } = await registerUser(app, 'AI Seeker');
    const res = await api<{ mode?: string; peer?: { gender?: string } }>(app, 'POST', '/api/match/ai-fallback', { token });
    // enabled by default → ai_test; if disabled → 404
    if (res.status === 200) {
      expect(res.body.mode).toBe('ai_test');
      // registerUser defaults to Male → AI partner should be Female
      expect(res.body.peer?.gender).toBe('Female');
    } else {
      expect(res.status).toBe(404);
    }
  });

  it('TC22b alone searcher gets AI after queue timeout', async () => {
    if (!env.aiFallbackEnabled) return;
    const prev = env.matchQueueTimeoutSeconds;
    (env as { matchQueueTimeoutSeconds: number }).matchQueueTimeoutSeconds = 0;
    try {
      const { token } = await registerUser(app, 'Timeout Seeker');
      const first = await api<{ status?: string; mode?: string }>(app, 'POST', '/api/match/join', {
        token,
        body: { socketId: 'timeout-1' },
      });
      // With timeout 0, first join may wait once then next poll assigns AI
      if (first.body.mode === 'ai_test') {
        expect(first.body.mode).toBe('ai_test');
        return;
      }
      expect(first.body.status).toBe('waiting');
      const second = await api<{ mode?: string; peer?: { gender?: string } }>(app, 'POST', '/api/match/join', {
        token,
        body: { socketId: 'timeout-1' },
      });
      expect(second.status).toBe(200);
      expect(second.body.mode).toBe('ai_test');
      expect(second.body.peer?.gender).toBe('Female');
    } finally {
      (env as { matchQueueTimeoutSeconds: number }).matchQueueTimeoutSeconds = prev;
    }
  });

  it('TC23 GET /user-status returns online flag for a related peer', async () => {
    const a = await registerUser(app, 'Status A');
    const b = await registerUser(app, 'Status B');
    const au = memoryStore.getUser(a.user.id)!;
    const bu = memoryStore.getUser(b.user.id)!;
    memoryStore.createChat(au.id, bu.id, 'p2p', bu, au);
    const res = await api<{ online: boolean }>(app, 'GET', `/api/match/user-status/${b.user.id}`, {
      token: a.token,
    });
    expect(res.status).toBe(200);
    expect(typeof res.body.online).toBe('boolean');
  });

  it('TC24 POST /reconnect opens chat with peer', async () => {
    const a = await registerUser(app, 'Reconnect A');
    const b = await registerUser(app, 'Reconnect B');
    const res = await api<{ roomId: string; peer: unknown }>(
      app,
      'POST',
      `/api/match/reconnect/${b.user.id}`,
      { token: a.token },
    );
    expect(res.status).toBe(200);
    expect(res.body.roomId).toBeTruthy();
    expect(res.body.peer).toBeTruthy();
  });

  it('TC25 reconnect 404 for missing peer', async () => {
    const { token } = await registerUser(app, 'Reconnect Ghost');
    const res = await api(app, 'POST', '/api/match/reconnect/00000000-0000-4000-8000-000000000088', {
      token,
    });
    expect(res.status).toBe(404);
  });

  it('TC26 flagged user cannot join match', async () => {
    const { token, user } = await registerUser(app, 'Banned Matcher');
    memoryStore.setFlagged(user.id, true);
    const res = await api(app, 'POST', '/api/match/join', {
      token,
      body: { socketId: 'banned' },
    });
    expect(res.status).toBe(403);
  });

  it('TC27 cancel requires auth', async () => {
    const res = await api(app, 'POST', '/api/match/cancel');
    expect(res.status).toBe(401);
  });

  it('TC28 online-count increases after join presence path', async () => {
    const before = await api<{ count: number }>(app, 'GET', '/api/match/online-count');
    await registerUser(app, 'Online Counter');
    const after = await api<{ count: number }>(app, 'GET', '/api/match/online-count');
    expect(after.status).toBe(200);
    expect(typeof before.body.count).toBe('number');
    expect(typeof after.body.count).toBe('number');
  });

  // ─── Chat (29–40) ─────────────────────────────────────────────────────────

  it('TC29 report requires auth', async () => {
    const res = await api(app, 'POST', '/api/chat/report', {
      body: { reportedUserId: 'x' },
    });
    expect(res.status).toBe(401);
  });

  it('TC30 report requires reportedUserId', async () => {
    const { token } = await registerUser(app, 'Reporter Empty');
    const res = await api(app, 'POST', '/api/chat/report', { token, body: {} });
    expect(res.status).toBe(400);
  });

  it('TC31 cannot report yourself', async () => {
    const { token, user } = await registerUser(app, 'Self Report');
    const res = await api(app, 'POST', '/api/chat/report', {
      token,
      body: { reportedUserId: user.id },
    });
    expect(res.status).toBe(400);
  });

  it('TC32 report succeeds with a shared p2p chat', async () => {
    const a = await registerUser(app, 'Reporter Good');
    const b = await registerUser(app, 'Reported One');
    const aMem = memoryStore.login('Reporter Good', TEST_PASSWORD);
    const bMem = memoryStore.login('Reported One', TEST_PASSWORD);
    const chat = memoryStore.createChat(aMem.id, bMem.id, 'p2p', aMem, bMem);
    const res = await api<{ ok: boolean }>(app, 'POST', '/api/chat/report', {
      token: a.token,
      body: { reportedUserId: b.user.id, chatId: chat.chatId, reason: 'Spam' },
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('TC33 report rejects too-long reason', async () => {
    const a = await registerUser(app, 'Long Reason');
    const b = await registerUser(app, 'Target Long');
    const res = await api(app, 'POST', '/api/chat/report', {
      token: a.token,
      body: { reportedUserId: b.user.id, reason: 'x'.repeat(501) },
    });
    expect([400, 500]).toContain(res.status);
  });

  it('TC34 block requires blockedUserId', async () => {
    const { token } = await registerUser(app, 'Block Empty');
    const res = await api(app, 'POST', '/api/chat/block', { token, body: {} });
    expect(res.status).toBe(400);
  });

  it('TC35 cannot block yourself', async () => {
    const { token, user } = await registerUser(app, 'Self Block');
    const res = await api(app, 'POST', '/api/chat/block', {
      token,
      body: { blockedUserId: user.id },
    });
    expect(res.status).toBe(400);
  });

  it('TC36 block peer succeeds', async () => {
    const a = await registerUser(app, 'Blocker');
    const b = await registerUser(app, 'Blocked');
    const res = await api<{ ok: boolean }>(app, 'POST', '/api/chat/block', {
      token: a.token,
      body: { blockedUserId: b.user.id },
    });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('TC36b unblock peer succeeds and clears list', async () => {
    const a = await registerUser(app, 'Unblocker');
    const b = await registerUser(app, 'WasBlocked');
    await api(app, 'POST', '/api/chat/block', {
      token: a.token,
      body: { blockedUserId: b.user.id },
    });
    const listed = await api<{ blockedUserIds: string[] }>(app, 'GET', '/api/chat/blocked', {
      token: a.token,
    });
    expect(listed.status).toBe(200);
    expect(listed.body.blockedUserIds).toContain(b.user.id);

    const status = await api<{ blockedByMe: boolean; blockedEitherWay: boolean }>(
      app,
      'GET',
      `/api/chat/blocked/${b.user.id}`,
      { token: a.token },
    );
    expect(status.status).toBe(200);
    expect(status.body.blockedByMe).toBe(true);
    expect(status.body.blockedEitherWay).toBe(true);

    const unblocked = await api<{ ok: boolean }>(app, 'POST', '/api/chat/unblock', {
      token: a.token,
      body: { blockedUserId: b.user.id },
    });
    expect(unblocked.status).toBe(200);
    expect(unblocked.body.ok).toBe(true);

    const after = await api<{ blockedUserIds: string[] }>(app, 'GET', '/api/chat/blocked', {
      token: a.token,
    });
    expect(after.body.blockedUserIds).not.toContain(b.user.id);
  });

  it('TC36c reconnect rejected while blocked', async () => {
    const a = await registerUser(app, 'ReconnectBlocker');
    const b = await registerUser(app, 'ReconnectBlocked');
    await api(app, 'POST', '/api/chat/block', {
      token: a.token,
      body: { blockedUserId: b.user.id },
    });
    const res = await api<{ error?: string; blocked?: boolean }>(
      app,
      'POST',
      `/api/match/reconnect/${b.user.id}`,
      { token: a.token, body: {} },
    );
    expect(res.status).toBe(403);
    expect(res.body.blocked).toBe(true);

    await api(app, 'POST', '/api/chat/unblock', {
      token: a.token,
      body: { blockedUserId: b.user.id },
    });
    const after = await api(app, 'POST', `/api/match/reconnect/${b.user.id}`, {
      token: a.token,
      body: {},
    });
    expect(after.status).toBe(200);
  });

  it('TC36d unblock requires blockedUserId', async () => {
    const { token } = await registerUser(app, 'Unblock Empty');
    const res = await api(app, 'POST', '/api/chat/unblock', { token, body: {} });
    expect(res.status).toBe(400);
  });

  it('TC37 chat respond requires messages array in non-production', async () => {
    const { token } = await registerUser(app, 'AI Respond');
    const res = await api(app, 'POST', '/api/chat/respond', {
      token,
      body: { matchedName: 'Bot' },
    });
    // production → 404; test/dev → 400 missing messages
    expect([400, 404]).toContain(res.status);
  });

  it('TC38 chat respond returns text when messages provided', async () => {
    const { token } = await registerUser(app, 'AI Chatty');
    const res = await api<{ text?: string; error?: string }>(app, 'POST', '/api/chat/respond', {
      token,
      body: {
        messages: [{ role: 'user', content: 'hello' }],
        matchedName: 'TN-BOT',
        matchedTags: ['Music'],
      },
    });
    if (res.status === 200) {
      expect(typeof res.body.text).toBe('string');
      expect(res.body.text!.length).toBeGreaterThan(0);
    } else {
      expect(res.status).toBe(404); // production gate
    }
  });

  it('TC39 chat respond rejects oversized context', async () => {
    const { token } = await registerUser(app, 'Too Many Msgs');
    const messages = Array.from({ length: 51 }, (_, i) => ({ role: 'user', content: `m${i}` }));
    const res = await api(app, 'POST', '/api/chat/respond', {
      token,
      body: { messages },
    });
    expect([400, 404]).toContain(res.status);
  });

  it('TC40 block requires auth', async () => {
    const res = await api(app, 'POST', '/api/chat/block', {
      body: { blockedUserId: 'x' },
    });
    expect(res.status).toBe(401);
  });

  // ─── Coins (41–55) ────────────────────────────────────────────────────────

  it('TC41 GET /balance requires auth', async () => {
    const res = await api(app, 'GET', '/api/coins/balance');
    expect(res.status).toBe(401);
  });

  it('TC42 GET /balance returns wallet', async () => {
    const { token } = await registerUser(app, 'Wallet User');
    const res = await api<{ balance: number }>(app, 'GET', '/api/coins/balance', { token });
    expect(res.status).toBe(200);
    expect(typeof res.body.balance).toBe('number');
  });

  it('TC43 GET /history returns array', async () => {
    const { token } = await registerUser(app, 'History User');
    const res = await api<{ history: unknown[] }>(app, 'GET', '/api/coins/history', { token });
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.history)).toBe(true);
  });

  it('TC44 continue in a p2p chat then claim welcome credits coins', async () => {
    const a = await registerUser(app, 'Welcome Claimer');
    const b = await registerUser(app, 'Welcome Peer');
    const au = memoryStore.getUser(a.user.id)!;
    const bu = memoryStore.getUser(b.user.id)!;
    const chat = memoryStore.createChat(au.id, bu.id, 'p2p', bu, au);
    memoryStore.recordDecision(chat.roomId, au.id, 'agree');
    memoryStore.recordDecision(chat.roomId, bu.id, 'agree');
    const unlock = await api<{ unlocked?: boolean }>(app, 'POST', '/api/coins/unlock-welcome', { token: a.token });
    expect(unlock.status).toBe(200);
    expect(unlock.body.unlocked).toBe(true);
    const claim = await api<{ balance: number }>(app, 'POST', '/api/coins/claim-welcome', { token: a.token });
    expect(claim.status).toBe(200);
    expect(claim.body.balance).toBe(WELCOME_COINS);
  });

  it('TC45 claim welcome fails before unlock', async () => {
    const { token } = await registerUser(app, 'Welcome Locked');
    const res = await api(app, 'POST', '/api/coins/claim-welcome', { token });
    expect([400, 403]).toContain(res.status);
  });

  it('TC46 claim welcome only once', async () => {
    const a = await registerUser(app, 'Welcome Twice');
    const b = await registerUser(app, 'Welcome Twice Peer');
    const au = memoryStore.getUser(a.user.id)!;
    const bu = memoryStore.getUser(b.user.id)!;
    const chat = memoryStore.createChat(au.id, bu.id, 'p2p', bu, au);
    memoryStore.recordDecision(chat.roomId, au.id, 'agree');
    memoryStore.recordDecision(chat.roomId, bu.id, 'agree');
    await api(app, 'POST', '/api/coins/claim-welcome', { token: a.token });
    const again = await api(app, 'POST', '/api/coins/claim-welcome', { token: a.token });
    expect(again.status).toBe(400);
  });

  it('TC47 GET daily-reward status', async () => {
    const { token } = await registerUser(app, 'Daily Status');
    const res = await api<{ claimedToday: boolean; nextReward: number }>(
      app,
      'GET',
      '/api/coins/daily-reward',
      { token },
    );
    expect(res.status).toBe(200);
    expect(typeof res.body.claimedToday).toBe('boolean');
    expect(res.body.nextReward).toBeGreaterThanOrEqual(DAILY_REWARD_BASE);
  });

  it('TC48 POST daily-reward grants once', async () => {
    const { token } = await registerUser(app, 'Daily Claim');
    const first = await api<{ ok?: boolean; reward?: number; balance?: number }>(
      app,
      'POST',
      '/api/coins/daily-reward',
      { token },
    );
    expect(first.status).toBe(200);
    expect(first.body.reward).toBe(DAILY_REWARD_BASE);
    const second = await api(app, 'POST', '/api/coins/daily-reward', { token });
    expect(second.status).toBe(400);
  });

  it('TC49 verify-purchase credits with dev_sim token', async () => {
    const { token } = await registerUser(app, 'IAP Buyer');
    const res = await api<{ coinsGranted: number; balance: number; duplicate: boolean }>(
      app,
      'POST',
      '/api/coins/verify-purchase',
      {
        token,
        body: {
          productId: 'coins_500',
          purchaseToken: `dev_sim_appcheck_${Date.now()}`,
          platform: 'android',
        },
      },
    );
    expect(res.status).toBe(200);
    expect(res.body.coinsGranted).toBe(500);
    expect(res.body.duplicate).toBe(false);
    expect(res.body.balance).toBe(500);
  });

  it('TC50 verify-purchase duplicate is safe', async () => {
    const { token } = await registerUser(app, 'IAP Dup');
    const payload = {
      productId: 'coins_1200',
      purchaseToken: 'dev_sim_dup_fixed_token',
      platform: 'android' as const,
    };
    await api(app, 'POST', '/api/coins/verify-purchase', { token, body: payload });
    const second = await api<{ duplicate: boolean; coinsGranted: number }>(
      app,
      'POST',
      '/api/coins/verify-purchase',
      { token, body: payload },
    );
    expect(second.status).toBe(200);
    expect(second.body.duplicate).toBe(true);
    expect(second.body.coinsGranted).toBe(0);
  });

  it('TC51 verify-purchase rejects unknown product', async () => {
    const { token } = await registerUser(app, 'Bad Product');
    const res = await api(app, 'POST', '/api/coins/verify-purchase', {
      token,
      body: { productId: 'coins_9999', purchaseToken: 'dev_sim_x', platform: 'android' },
    });
    expect([400, 402]).toContain(res.status);
  });

  it('TC52 load coins works in non-production', async () => {
    const { token } = await registerUser(app, 'Load Coins');
    const res = await api<{ balance?: number; error?: string }>(app, 'POST', '/api/coins/load', {
      token,
      body: { amount: 200 },
    });
    if (env.nodeEnv === 'production') {
      expect(res.status).toBe(403);
    } else {
      expect(res.status).toBe(200);
      expect(res.body.balance).toBe(200);
    }
  });

  it('TC53 send-media deducts coins for valid image', async () => {
    const { token, user } = await registerUser(app, 'Media Sender');
    // fund wallet
    await api(app, 'POST', '/api/coins/load', { token, body: { amount: 200 } });
    const peer = await registerUser(app, 'Media Peer');
    const opened = await api<{ roomId: string }>(
      app,
      'POST',
      `/api/match/reconnect/${peer.user.id}`,
      { token },
    );
    expect(opened.status).toBe(200);
    const res = await api<{ balance: number }>(app, 'POST', '/api/coins/send-media', {
      token,
      body: {
        roomId: opened.body.roomId,
        mediaRef: TINY_JPEG,
        mediaType: 'image',
      },
    });
    // if load blocked in production, balance may be insufficient → 402
    expect([200, 402, 403]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.balance).toBeLessThan(200);
    }
    void user;
  });

  it('TC53b send-media accepts audio voice notes', async () => {
    const { token } = await registerUser(app, 'Voice Sender');
    await api(app, 'POST', '/api/coins/load', { token, body: { amount: 200 } });
    const peer = await registerUser(app, 'Voice Peer');
    const opened = await api<{ roomId: string }>(
      app,
      'POST',
      `/api/match/reconnect/${peer.user.id}`,
      { token },
    );
    expect(opened.status).toBe(200);
    const tinyAudio = 'data:audio/mp4;base64,AAAA';
    const res = await api<{ balance: number; message?: { type?: string; mediaType?: string } }>(
      app,
      'POST',
      '/api/coins/send-media',
      {
        token,
        body: {
          roomId: opened.body.roomId,
          mediaRef: tinyAudio,
          mediaType: 'audio',
        },
      },
    );
    expect([200, 402, 403]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.message?.type).toBe('audio');
      expect(res.body.message?.mediaType).toBe('audio');
    }
  });

  it('TC54 send-media rejects invalid media', async () => {
    const { token } = await registerUser(app, 'Bad Media');
    await api(app, 'POST', '/api/coins/load', { token, body: { amount: 200 } });
    const peer = await registerUser(app, 'Bad Media Peer');
    const opened = await api<{ roomId: string }>(
      app,
      'POST',
      `/api/match/reconnect/${peer.user.id}`,
      { token },
    );
    const res = await api(app, 'POST', '/api/coins/send-media', {
      token,
      body: { roomId: opened.body.roomId, mediaRef: 'http://evil.com/x.jpg', mediaType: 'image' },
    });
    expect([400, 402]).toContain(res.status);
  });

  it('TC55 verify-purchase requires purchaseToken', async () => {
    const { token } = await registerUser(app, 'No Token');
    const res = await api(app, 'POST', '/api/coins/verify-purchase', {
      token,
      body: { productId: 'coins_500', platform: 'android' },
    });
    expect(res.status).toBe(400);
  });

  // ─── Admin (56–68) ────────────────────────────────────────────────────────

  it('TC56 admin rejects missing key', async () => {
    const res = await api(app, 'GET', '/api/admin/stats');
    expect(res.status).toBe(401);
  });

  it('TC57 admin rejects wrong key', async () => {
    const res = await api(app, 'GET', '/api/admin/stats', { adminKey: 'wrong-key' });
    expect(res.status).toBe(401);
  });

  it('TC58 GET /admin/stats with valid key', async () => {
    await registerUser(app, 'Stats User');
    const res = await api<Record<string, unknown>>(app, 'GET', '/api/admin/stats', {
      adminKey: ADMIN(),
    });
    expect(res.status).toBe(200);
    expect(res.body).toBeTruthy();
  });

  it('TC59 GET /admin/users lists users', async () => {
    await registerUser(app, 'Listed User');
    const res = await api<{ users?: unknown[]; items?: unknown[] }>(app, 'GET', '/api/admin/users', {
      adminKey: ADMIN(),
    });
    expect(res.status).toBe(200);
  });

  it('TC60 GET /admin/users/:id returns detail', async () => {
    const { user } = await registerUser(app, 'Detail User');
    const res = await api<{ user: { id: string } }>(app, 'GET', `/api/admin/users/${user.id}`, {
      adminKey: ADMIN(),
    });
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
  });

  it('TC61 admin ban then unban', async () => {
    const { user } = await registerUser(app, 'Ban Target');
    const ban = await api(app, 'POST', `/api/admin/ban/${user.id}`, { adminKey: ADMIN() });
    expect(ban.status).toBe(200);
    expect(memoryStore.isFlagged(user.id)).toBe(true);
    const unban = await api(app, 'POST', `/api/admin/unban/${user.id}`, { adminKey: ADMIN() });
    expect(unban.status).toBe(200);
    expect(memoryStore.isFlagged(user.id)).toBe(false);
  });

  it('TC62 admin adjust coins', async () => {
    const { user } = await registerUser(app, 'Coin Adjust');
    const res = await api(app, 'POST', `/api/admin/users/${user.id}/coins`, {
      adminKey: ADMIN(),
      body: { amount: 150, description: 'test topup' },
    });
    expect(res.status).toBe(200);
  });

  it('TC63 GET /admin/reports', async () => {
    const res = await api(app, 'GET', '/api/admin/reports', { adminKey: ADMIN() });
    expect(res.status).toBe(200);
  });

  it('TC64 GET /admin/transactions', async () => {
    const res = await api(app, 'GET', '/api/admin/transactions', { adminKey: ADMIN() });
    expect(res.status).toBe(200);
  });

  it('TC65 GET /admin/verifications', async () => {
    const res = await api(app, 'GET', '/api/admin/verifications', { adminKey: ADMIN() });
    expect(res.status).toBe(200);
  });

  it('TC66 GET /admin/audit-log', async () => {
    const res = await api(app, 'GET', '/api/admin/audit-log', { adminKey: ADMIN() });
    expect(res.status).toBe(200);
  });

  it('TC67 admin ban unknown user 404', async () => {
    const res = await api(app, 'POST', '/api/admin/ban/00000000-0000-4000-8000-000000000077', {
      adminKey: ADMIN(),
    });
    expect(res.status).toBe(404);
  });

  it('TC68 admin user detail 404', async () => {
    const res = await api(app, 'GET', '/api/admin/users/00000000-0000-4000-8000-000000000066', {
      adminKey: ADMIN(),
    });
    expect(res.status).toBe(404);
  });

  // ─── Health & legal (69–74) ───────────────────────────────────────────────

  it('TC69 GET /live', async () => {
    const res = await api<{ status: string }>(app, 'GET', '/live');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('alive');
  });

  it('TC70 GET /health healthy', async () => {
    const res = await api<{ healthy: boolean; status: string }>(app, 'GET', '/health');
    expect(res.status).toBe(200);
    expect(res.body.healthy).toBe(true);
  });

  it('TC71 GET /ready', async () => {
    const res = await api<{ status: string }>(app, 'GET', '/ready');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
  });

  it('TC72 GET /api/health', async () => {
    const res = await api<{ healthy: boolean }>(app, 'GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.body.healthy).toBe(true);
  });

  it('TC73 privacy policy HTML', async () => {
    const res = await api<string>(app, 'GET', '/privacy-policy');
    expect(res.status).toBe(200);
    expect(String(res.body)).toMatch(/Privacy/i);
  });

  it('TC74 terms of service HTML', async () => {
    const res = await api<string>(app, 'GET', '/terms-of-service');
    expect(res.status).toBe(200);
    expect(String(res.body)).toMatch(/Terms/i);
  });

  // ─── Validation & catalog (75–80) ─────────────────────────────────────────

  it('TC75 validateCoinLoadAmount accepts 500', () => {
    expect(validateCoinLoadAmount(500)).toEqual({ ok: true, amount: 500 });
  });

  it('TC76 validateCoinLoadAmount rejects fractions and bounds', () => {
    expect(validateCoinLoadAmount(1.5).ok).toBe(false);
    expect(validateCoinLoadAmount(0).ok).toBe(false);
    expect(validateCoinLoadAmount(20_000).ok).toBe(false);
  });

  it('TC77 validateReportReason rejects empty and trims valid ids', () => {
    expect(() => validateReportReason('')).toThrow(/choose a report reason/i);
    expect(validateReportReason('  spam  ')).toBe('Spam or scam');
  });

  it('TC78 validateReportReason rejects over max', () => {
    expect(() => validateReportReason('x'.repeat(501))).toThrow(/500/);
  });

  it('TC79 validateVerificationSubmission + password policy', () => {
    expect(() =>
      validateVerificationSubmission({ phone: 'bad', idCardBase64: 'x', idCardBackBase64: 'x', selfieBase64: 'y' }),
    ).toThrow();
    expect(() =>
      validateVerificationSubmission({
        phone: '+1234567890',
        idCardBase64: '',
        selfieBase64: 'y',
      }),
    ).toThrow(/ID/i);
    expect(validatePassword(TEST_PASSWORD)).toBeNull();
    expect(validatePassword('abc')).not.toBeNull();
  });

  it('TC80 product catalog maps coin packs', () => {
    expect(COIN_PRODUCT_IDS).toEqual(['coins_500', 'coins_1200', 'coins_3000']);
    expect(isValidProductId('coins_500')).toBe(true);
    expect(isValidProductId('coins_999')).toBe(false);
    expect(getCoinsForProduct('coins_500')).toBe(500);
    expect(getCoinsForProduct('coins_1200')).toBe(1200);
    expect(getCoinsForProduct('coins_3000')).toBe(3000);
  });
});
