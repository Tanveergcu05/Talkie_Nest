import { describe, expect, it } from 'vitest';
import { createAppChecker, registerUser, api, TEST_PASSWORD } from './helpers/appFactory.js';

describe('lookup by Talkie ID or display name', () => {
  it('finds a user by display name', async () => {
    const app = createAppChecker();
    const target = await registerUser(app, 'Ahmed Khan');
    const seeker = await registerUser(app, 'Seeker One');
    await api(app, 'POST', '/api/coins/load', { token: seeker.token, body: { amount: 200 } });
    const res = await api<{ user: { displayName: string; userId: string } }>(
      app,
      'POST',
      '/api/match/lookup',
      { token: seeker.token, body: { talkieId: 'ahmed khan' } },
    );
    expect(res.status).toBe(200);
    expect(res.body.user.displayName).toBe('Ahmed Khan');
    expect(res.body.user.userId).toBe(target.user.userId);
  });

  it('finds a user by Talkie ID', async () => {
    const app = createAppChecker();
    const target = await registerUser(app, 'Id Target', { customUserId: 'TN-AHMED99' });
    const seeker = await registerUser(app, 'Seeker Two');
    await api(app, 'POST', '/api/coins/load', { token: seeker.token, body: { amount: 200 } });
    const res = await api<{ user: { userId: string } }>(
      app,
      'POST',
      '/api/match/lookup',
      { token: seeker.token, body: { talkieId: 'TN-AHMED99' } },
    );
    expect(res.status).toBe(200);
    expect(res.body.user.userId).toBe('TN-AHMED99');
    expect(target.user.displayName).toBe('Id Target');
  });

  it('returns 404 for an unknown name', async () => {
    const app = createAppChecker();
    const seeker = await registerUser(app, 'Seeker Three');
    await api(app, 'POST', '/api/coins/load', { token: seeker.token, body: { amount: 200 } });
    const res = await api(app, 'POST', '/api/match/lookup', {
      token: seeker.token,
      body: { talkieId: 'notarealperson' },
    });
    expect(res.status).toBe(404);
  });
});
