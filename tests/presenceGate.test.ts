import { describe, expect, it } from 'vitest';
import { memoryStore, setUseMemoryStoreForTests } from '../server/store/memory.js';
import { createAppChecker, api, registerUser } from './helpers/appFactory.js';

setUseMemoryStoreForTests(true);

describe('presence gate (File 2 Phase 5)', () => {
  it('404s when a stranger asks if an unrelated user is online', async () => {
    const app = createAppChecker();
    const a = await registerUser(app, 'Presence Stranger');
    const b = await registerUser(app, 'Presence Target');
    const res = await api(app, 'GET', `/api/match/user-status/${b.user.id}`, { token: a.token });
    expect(res.status).toBe(404);
    expect((res.body as { online?: boolean }).online).toBeUndefined();
  });

  it('returns online for a shared p2p chat', async () => {
    const app = createAppChecker();
    const a = await registerUser(app, 'Presence Peer A');
    const b = await registerUser(app, 'Presence Peer B');
    const au = memoryStore.getUser(a.user.id)!;
    const bu = memoryStore.getUser(b.user.id)!;
    memoryStore.createChat(au.id, bu.id, 'p2p', bu, au);
    const res = await api<{ online: boolean }>(app, 'GET', `/api/match/user-status/${b.user.id}`, {
      token: a.token,
    });
    expect(res.status).toBe(200);
    expect(typeof res.body.online).toBe('boolean');
  });

  it('returns online after a block even without a chat', async () => {
    const app = createAppChecker();
    const a = await registerUser(app, 'Presence Blocker');
    const b = await registerUser(app, 'Presence Blocked');
    memoryStore.blockUser(a.user.id, b.user.id);
    const res = await api<{ online: boolean }>(app, 'GET', `/api/match/user-status/${b.user.id}`, {
      token: a.token,
    });
    expect(res.status).toBe(200);
    expect(typeof res.body.online).toBe('boolean');
  });

  it('lets a user read their own presence', async () => {
    const app = createAppChecker();
    const a = await registerUser(app, 'Presence Self');
    const res = await api<{ online: boolean }>(app, 'GET', `/api/match/user-status/${a.user.id}`, {
      token: a.token,
    });
    expect(res.status).toBe(200);
    expect(typeof res.body.online).toBe('boolean');
  });
});
