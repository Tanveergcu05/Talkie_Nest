import { describe, expect, it } from 'vitest';
import { memoryStore, setUseMemoryStoreForTests } from '../server/store/memory.js';
import { createAppChecker, api, registerUser } from './helpers/appFactory.js';

setUseMemoryStoreForTests(true);

const ID_SEARCH_COST = 100;

describe('free lookup removal (File 2 Phase 3)', () => {
  it('GET /api/match/lookup/:talkieId is gone even with a real Talkie ID', async () => {
    const app = createAppChecker();
    const searcher = await registerUser(app, 'Lookup Getter');
    const target = await registerUser(app, 'Lookup Target');
    const talkieId = encodeURIComponent(target.user.userId);

    const unauth = await api(app, 'GET', `/api/match/lookup/${talkieId}`);
    expect(unauth.status).toBe(404);
    expect((unauth.body as { user?: unknown }).user).toBeUndefined();

    const authed = await api(app, 'GET', `/api/match/lookup/${talkieId}`, {
      token: searcher.token,
    });
    expect(authed.status).toBe(404);
    expect((authed.body as { user?: unknown }).user).toBeUndefined();
    expect(JSON.stringify(authed.body)).not.toContain(target.user.id);
  });

  it('POST /lookup without coins does not leak the internal id', async () => {
    const app = createAppChecker();
    const searcher = await registerUser(app, 'Lookup Broke');
    const target = await registerUser(app, 'Lookup Hidden');
    expect(memoryStore.getCoinBalance(searcher.user.id)).toBe(0);

    const res = await api<{ user?: { id?: string }; needCoins?: boolean }>(
      app,
      'POST',
      '/api/match/lookup',
      { token: searcher.token, body: { talkieId: target.user.userId } },
    );
    expect(res.status).toBe(402);
    expect(res.body.needCoins).toBe(true);
    expect(res.body.user).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain(target.user.id);
  });

  it('paid POST /lookup returns id to the paying caller and deducts coins', async () => {
    const app = createAppChecker();
    const searcher = await registerUser(app, 'Lookup Paid');
    const target = await registerUser(app, 'Lookup Found');
    const load = await api<{ balance: number }>(app, 'POST', '/api/coins/load', {
      token: searcher.token,
      body: { amount: 250 },
    });
    expect(load.status).toBe(200);

    const res = await api<{
      balance: number;
      cost: number;
      user: { id: string; userId: string; displayName: string };
    }>(app, 'POST', '/api/match/lookup', {
      token: searcher.token,
      body: { talkieId: target.user.userId },
    });
    expect(res.status).toBe(200);
    expect(res.body.cost).toBe(ID_SEARCH_COST);
    expect(res.body.user.id).toBe(target.user.id);
    expect(res.body.user.userId).toBe(target.user.userId);
    expect(res.body.user.displayName).toBe('Lookup Found');
    expect(res.body.balance).toBe(250 - ID_SEARCH_COST);
  });
});
