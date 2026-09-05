import { describe, expect, it } from 'vitest';
import { createAppChecker, api, registerUser } from '../helpers/appFactory.js';
import { requestApp } from '../helpers/http.js';

const app = createAppChecker();

describe('break: malformed / missing / unexpected API payloads', () => {
  it('malformed JSON returns 400 Invalid JSON instead of HTML 500', async () => {
    const res = await api(app, 'POST', '/api/auth/login', { rawBody: '{not json' });
    expect(res.status).toBe(400);
    expect((res.body as { error: string }).error).toMatch(/json/i);
  });

  it('empty JSON body and missing fields stay 400', async () => {
    const emptyObj = await api(app, 'POST', '/api/auth/login', { body: {} });
    expect(emptyObj.status).toBe(400);

    const emptyRaw = await api(app, 'POST', '/api/match/join', {
      token: (await registerUser(app, 'Join Empty')).token,
      rawBody: '',
    });
    expect([200, 400]).toContain(emptyRaw.status);
    expect(emptyRaw.status).not.toBe(500);
  });

  it('match join with no body still waits instead of crashing', async () => {
    const { token } = await registerUser(app, 'Join Nobody');
    const res = await api<{ status?: string }>(app, 'POST', '/api/match/join', { token });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('waiting');
  });

  it('match lookup rejects empty, short, and missing talkie IDs', async () => {
    const { token } = await registerUser(app, 'Lookup User');
    expect((await api(app, 'POST', '/api/match/lookup', { token, body: {} })).status).toBe(400);
    expect((await api(app, 'POST', '/api/match/lookup', { token, body: { talkieId: '  ' } })).status).toBe(400);
    expect((await api(app, 'POST', '/api/match/lookup', { token, body: { talkieId: 'ab' } })).status).toBe(400);
  });

  it('rejects reconnect to self and missing peer', async () => {
    const { token, user } = await registerUser(app, 'Self Reconnect');
    const self = await api(app, 'POST', `/api/match/reconnect/${user.id}`, { token });
    expect(self.status).toBe(400);

    const ghost = await api(app, 'POST', '/api/match/reconnect/not-a-real-user', { token });
    expect(ghost.status).toBe(404);
  });

  it('chat report/block without body is 400 not 500', async () => {
    const { token } = await registerUser(app, 'Reporter Break');
    expect((await api(app, 'POST', '/api/chat/report', { token })).status).toBe(400);
    expect((await api(app, 'POST', '/api/chat/block', { token })).status).toBe(400);
    expect((await api(app, 'POST', '/api/chat/unblock', { token, body: { blockedUserId: null } })).status).toBe(400);
  });

  it('cancellation leaves the user able to join again', async () => {
    const { token } = await registerUser(app, 'Cancel Flow');
    expect((await api(app, 'POST', '/api/match/join', { token })).status).toBe(200);
    const cancel = await api<{ ok: boolean }>(app, 'POST', '/api/match/cancel', { token });
    expect(cancel.status).toBe(200);
    expect(cancel.body.ok).toBe(true);
    const again = await api<{ status: string }>(app, 'POST', '/api/match/join', { token });
    expect(again.status).toBe(200);
    expect(again.body.status).toBe('waiting');
  });

  it('client abort (interrupted / backgrounded request) does not take down the next request', async () => {
    const { token } = await registerUser(app, 'Abort User');
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(
      requestApp(app, 'GET', '/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
      }),
    ).rejects.toThrow();

    const next = await api<{ user: { displayName: string } }>(app, 'GET', '/api/auth/me', { token });
    expect(next.status).toBe(200);
    expect(next.body.user.displayName).toBe('Abort User');
  });

  it('unexpected navigation: profile read after a failed patch stays consistent', async () => {
    const { token, user } = await registerUser(app, 'Nav User');
    const failed = await api(app, 'PATCH', '/api/auth/me', { token, body: { age: -1 } });
    expect(failed.status).toBe(400);
    const me = await api<{ user: { displayName: string; id: string } }>(app, 'GET', '/api/auth/me', { token });
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(user.id);
    expect(me.body.user.displayName).toBe('Nav User');
  });

  it('health remains available during rapid repeated requests', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => api<{ ok?: boolean }>(app, 'GET', '/api/health')),
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
  });
});
