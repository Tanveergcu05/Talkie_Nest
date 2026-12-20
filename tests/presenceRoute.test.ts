import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { hashPassword } from '../server/utils/password.js';
import { requestApp } from './helpers/http.js';

const TEST_JWT_SECRET = 'test-jwt-secret-at-least-32-characters-long';

describe('POST /api/match/presence (batch online status)', () => {
  const originalJwt = process.env.JWT_SECRET;
  const originalEnv = process.env.NODE_ENV;
  let app: express.Express;
  let token: string;
  let onlineId: string;
  let offlineId: string;
  let presenceMax: number;

  beforeAll(async () => {
    process.env.NODE_ENV = 'development';
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    vi.resetModules();
    const { memoryStore, setUseMemoryStoreForTests } = await import('../server/store/memory.js');
    setUseMemoryStoreForTests(true);

    const mk = (name: string) => memoryStore.register({
      fullName: name, age: 25, gender: 'Male', interests: ['Music'], passwordHash: hashPassword('pass1234'),
    });
    const me = mk('PresenceMe');
    const friendOn = mk('PresenceOn');
    const friendOff = mk('PresenceOff');
    onlineId = friendOn.id;
    offlineId = friendOff.id;
    memoryStore.setOnline(onlineId, 'sock-1');

    token = jwt.sign({ id: me.id, userId: me.user_id, displayName: me.display_name }, TEST_JWT_SECRET, { expiresIn: '1h' });

    const { default: matchRoutes } = await import('../server/routes/match.js');
    const { PRESENCE_BATCH_MAX } = await import('../server/services/matchService.js');
    presenceMax = PRESENCE_BATCH_MAX;
    app = express();
    app.use(express.json());
    app.use('/api/match', matchRoutes);
  }, 120_000); // first import of the match routes can be slow on CI / low-end machines

  afterAll(() => {
    process.env.JWT_SECRET = originalJwt;
    process.env.NODE_ENV = originalEnv;
    vi.resetModules();
  });

  const auth = () => ({ Authorization: `Bearer ${token}` });

  it('returns an online map for many ids in one call', async () => {
    const res = await requestApp<{ online: Record<string, boolean> }>(app, 'POST', '/api/match/presence', {
      headers: auth(),
      body: { ids: [onlineId, offlineId, onlineId, 'no-such-user'] },
    });
    expect(res.status).toBe(200);
    expect(res.body.online).toEqual({ [onlineId]: true, [offlineId]: false, 'no-such-user': false });
  });

  it('ignores blank / non-string ids instead of failing', async () => {
    const res = await requestApp<{ online: Record<string, boolean> }>(app, 'POST', '/api/match/presence', {
      headers: auth(),
      body: { ids: [onlineId, '', 42, null, '   '] },
    });
    expect(res.status).toBe(200);
    expect(res.body.online).toEqual({ [onlineId]: true });
  });

  it('accepts an empty list', async () => {
    const res = await requestApp<{ online: Record<string, boolean> }>(app, 'POST', '/api/match/presence', {
      headers: auth(), body: { ids: [] },
    });
    expect(res.status).toBe(200);
    expect(res.body.online).toEqual({});
  });

  it('rejects a missing ids array and oversized batches', async () => {
    const noIds = await requestApp(app, 'POST', '/api/match/presence', { headers: auth(), body: {} });
    expect(noIds.status).toBe(400);
    const tooMany = await requestApp(app, 'POST', '/api/match/presence', {
      headers: auth(),
      body: { ids: Array.from({ length: presenceMax + 1 }, (_, i) => `u${i}`) },
    });
    expect(tooMany.status).toBe(400);
  });

  it('requires auth', async () => {
    const res = await requestApp(app, 'POST', '/api/match/presence', { body: { ids: [onlineId] } });
    expect(res.status).toBe(401);
  });

  it('keeps the legacy GET /user-status/:id endpoint for older app builds', async () => {
    const res = await requestApp<{ online: boolean }>(app, 'GET', `/api/match/user-status/${onlineId}`, { headers: auth() });
    expect(res.status).toBe(200);
    expect(res.body.online).toBe(true);
  });
});
