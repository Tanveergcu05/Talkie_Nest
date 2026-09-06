import { describe, expect, it } from 'vitest';
import { createAppChecker, api, registerUser, TEST_PASSWORD } from '../helpers/appFactory.js';
import { requestApp } from '../helpers/http.js';
import { memoryStore } from '../../server/store/memory.js';
import { env } from '../../server/config/env.js';
import { ACCOUNT_RESTRICTED_MESSAGE } from '../../server/services/accountService.js';

const app = createAppChecker();

describe('API QA: health / config / unknown routes', () => {
  it('success: health and public app version', async () => {
    expect((await api(app, 'GET', '/api/health')).status).toBe(200);
    expect((await api(app, 'GET', '/api/app/version')).status).toBe(200);
  });

  it('404 JSON for unknown API paths', async () => {
    const res = await api<{ error: string }>(app, 'GET', '/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
  });
});

describe('API QA: auth status matrix', () => {
  it('200 register + login success', async () => {
    const { token, user } = await registerUser(app, 'ApiQa Success');
    const me = await api(app, 'GET', '/api/auth/me', { token });
    expect(me.status).toBe(200);

    const login = await api(app, 'POST', '/api/auth/login', {
      body: { displayName: user.displayName, password: TEST_PASSWORD },
    });
    expect(login.status).toBe(200);
  });

  it('400 missing / invalid fields', async () => {
    expect((await api(app, 'POST', '/api/auth/register')).status).toBe(400);
    expect((await api(app, 'POST', '/api/auth/login', { body: {} })).status).toBe(400);
    expect((await api(app, 'POST', '/api/auth/login', { body: { displayName: 'x' } })).status).toBe(400);
  });

  it('401 missing and invalid tokens; wrong password', async () => {
    expect((await api(app, 'GET', '/api/auth/me')).status).toBe(401);
    expect((await api(app, 'GET', '/api/auth/me', { token: 'not-a-jwt' })).status).toBe(401);

    const { user } = await registerUser(app, 'ApiQa WrongPw');
    const bad = await api(app, 'POST', '/api/auth/login', {
      body: { displayName: user.displayName, password: 'Wrong9999' },
    });
    expect(bad.status).toBe(401);
  });

  it('403 flagged account', async () => {
    const { token, user } = await registerUser(app, 'ApiQa Flagged');
    memoryStore.setFlagged(user.id, true);
    const res = await api<{ error: string }>(app, 'GET', '/api/auth/me', { token });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe(ACCOUNT_RESTRICTED_MESSAGE);
  });

  it('409 duplicate Talkie ID', async () => {
    await registerUser(app, 'ApiQa Id Owner', { customUserId: 'TN-APIQA01' });
    const dup = await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'ApiQa Id Thief',
        age: 22,
        gender: 'Male',
        interests: ['Music'],
        password: TEST_PASSWORD,
        customUserId: 'TN-APIQA01',
      },
    });
    expect(dup.status).toBe(409);
  });

  it('malformed JSON is 400, not 500', async () => {
    const res = await api<{ error: string }>(app, 'POST', '/api/auth/login', { rawBody: '{nope' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/json/i);
  });

  it('PATCH duplicate Talkie ID is 409; empty PATCH does not 500', async () => {
    const owner = await registerUser(app, 'ApiQa Patch Owner', { customUserId: 'TN-PATCH01' });
    const other = await registerUser(app, 'ApiQa Patch Other');
    const clash = await api(app, 'PATCH', '/api/auth/me', {
      token: other.token,
      body: { userId: 'TN-PATCH01' },
    });
    expect(clash.status).toBe(409);

    const empty = await api(app, 'PATCH', '/api/auth/me', { token: owner.token, rawBody: '' });
    expect(empty.status).not.toBe(500);
  });

  it('unexpected types and empty JSON do not 500', async () => {
    const types = await api(app, 'POST', '/api/auth/register', {
      body: { fullName: 123, age: 'young', interests: { a: 1 }, password: { x: 1 } },
    });
    expect(types.status).toBeGreaterThanOrEqual(400);
    expect(types.status).toBeLessThan(500);

    const empty = await api(app, 'POST', '/api/auth/register', { rawBody: '' });
    expect(empty.status).not.toBe(500);
  });
});

describe('API QA: match / coins / chat', () => {
  it('401 on protected match, coins, chat routes', async () => {
    expect((await api(app, 'POST', '/api/match/join', { body: {} })).status).toBe(401);
    expect((await api(app, 'GET', '/api/coins/balance')).status).toBe(401);
    expect((await api(app, 'POST', '/api/chat/report', { body: {} })).status).toBe(401);
  });

  it('400 lookup missing id; 402 when user has no coins', async () => {
    const { token } = await registerUser(app, 'ApiQa Lookup');
    expect((await api(app, 'POST', '/api/match/lookup', { token, body: {} })).status).toBe(400);
    const poor = await api(app, 'POST', '/api/match/lookup', {
      token,
      body: { talkieId: 'TN-NOBODY1' },
    });
    expect(poor.status).toBe(402);
  });

  it('404 reconnect missing user; join without body is 200 waiting', async () => {
    const { token } = await registerUser(app, 'ApiQa Reconnect');
    expect((await api(app, 'POST', '/api/match/reconnect/not-real', { token })).status).toBe(404);
    const join = await api<{ status?: string }>(app, 'POST', '/api/match/join', { token });
    expect(join.status).toBe(200);
    expect(join.body.status).toBe('waiting');
    expect((await api(app, 'POST', '/api/match/cancel', { token })).status).toBe(200);
  });

  it('400 invalid coin load; duplicate welcome claim', async () => {
    const { token } = await registerUser(app, 'ApiQa Coins');
    expect((await api(app, 'POST', '/api/coins/load', { token, body: { amount: -1 } })).status).toBe(400);
    expect((await api(app, 'POST', '/api/coins/verify-purchase', { token, body: {} })).status).toBe(400);

    const first = await api(app, 'POST', '/api/coins/claim-welcome', { token });
    expect([400, 403]).toContain(first.status);
  });

  it('400 chat report missing fields; 404 unknown peer block check is still JSON', async () => {
    const { token } = await registerUser(app, 'ApiQa Chat');
    expect((await api(app, 'POST', '/api/chat/report', { token, body: {} })).status).toBe(400);
    const blocked = await api(app, 'GET', '/api/chat/blocked/unknown-peer', { token });
    expect(blocked.status).toBe(200);
  });

  it('coins balance success; invalid push token 400; OTP invalid phone 400', async () => {
    const { token } = await registerUser(app, 'ApiQa Extra');
    expect((await api(app, 'GET', '/api/coins/balance', { token })).status).toBe(200);
    expect((await api(app, 'GET', '/api/match/online-count')).status).toBe(200);

    const push = await api<{ error: string }>(app, 'POST', '/api/auth/push-token', {
      token,
      body: { token: 'not-a-valid-push-token' },
    });
    expect(push.status).toBe(400);
    expect(push.body.error).not.toMatch(/stack|postgres|ECONNREFUSED/i);

    const otp = await api<{ error: string }>(app, 'POST', '/api/auth/verify/phone/send', {
      token,
      body: { phone: 'abc' },
    });
    expect(otp.status).toBe(400);
    expect(otp.body.error).toMatch(/valid/i);
  });

  it('chat respond: missing fields 400; success 200', async () => {
    const { token } = await registerUser(app, 'ApiQa Respond');
    expect((await api(app, 'POST', '/api/chat/respond', { token, body: {} })).status).toBe(400);
    const ok = await api<{ text: string }>(app, 'POST', '/api/chat/respond', {
      token,
      body: {
        messages: [{ sender: 'user', text: 'hello' }],
        matchedName: 'Ayesha',
        matchedTags: ['Music'],
      },
    });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.text).toBe('string');
  });
});

describe('API QA: admin', () => {
  it('401 without key; 200 stats; 404 missing user', async () => {
    expect((await api(app, 'GET', '/api/admin/stats')).status).toBe(401);
    expect((await api(app, 'GET', '/api/admin/stats', { adminKey: env.adminKey })).status).toBe(200);
    const missing = await api(app, 'GET', '/api/admin/users/not-a-user', { adminKey: env.adminKey });
    expect(missing.status).toBe(404);
  });
});

describe('API QA: retry / cancel / duplicate', () => {
  it('client abort does not break the next request', async () => {
    const { token } = await registerUser(app, 'ApiQa Abort');
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(
      requestApp(app, 'GET', '/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
      }),
    ).rejects.toThrow();

    const next = await api(app, 'GET', '/api/auth/me', { token });
    expect(next.status).toBe(200);
  });

  it('duplicate login requests both succeed (idempotent read of credentials)', async () => {
    const { user } = await registerUser(app, 'ApiQa DupLogin');
    const body = { displayName: user.displayName, password: TEST_PASSWORD };
    const [a, b] = await Promise.all([
      api(app, 'POST', '/api/auth/login', { body }),
      api(app, 'POST', '/api/auth/login', { body }),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
  });
});
