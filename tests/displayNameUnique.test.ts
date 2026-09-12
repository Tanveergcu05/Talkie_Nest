import { describe, expect, it } from 'vitest';
import { memoryStore } from '../server/store/memory.js';
import { createAppChecker, registerUser, api, TEST_PASSWORD } from './helpers/appFactory.js';

describe('unique display names', () => {
  it('rejects registering the same display name twice', async () => {
    const app = createAppChecker();
    await registerUser(app, 'Phase4 Same Name');
    const res = await api<{ error?: string }>(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'Phase4 Same Name',
        age: 25,
        gender: 'Male',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already taken/i);
  });

  it('rejects a profile rename that steals another user\'s name', async () => {
    const app = createAppChecker();
    await registerUser(app, 'NameKeeper');
    const b = await registerUser(app, 'NameChanger');
    const memUser = memoryStore.getUser(b.user.id);
    if (memUser) {
      memUser.display_name_changed_at = new Date(
        Date.now() - 61 * 24 * 60 * 60 * 1000,
      ).toISOString();
    }
    const res = await api<{ error?: string }>(app, 'PATCH', '/api/auth/me', {
      token: b.token,
      body: { displayName: 'NameKeeper' },
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already taken/i);
    expect(memoryStore.getUser(b.user.id)?.display_name).toBe('NameChanger');
  });

  it('still logs in the original owner after a rejected duplicate register', async () => {
    const app = createAppChecker();
    const first = await registerUser(app, 'Login Owner');
    await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'Login Owner',
        age: 25,
        gender: 'Female',
        interests: ['Music'],
        password: 'Other1234',
      },
    });
    const login = await api<{ user?: { id: string } }>(app, 'POST', '/api/auth/login', {
      body: { displayName: 'Login Owner', password: TEST_PASSWORD },
    });
    expect(login.status).toBe(200);
    expect(login.body.user?.id).toBe(first.user.id);
  });
});
