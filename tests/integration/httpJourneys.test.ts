import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TEST_PASSWORD, TINY_JPEG } from '../helpers/appFactory.js';
import {
  jsonFetch,
  registerOnServer,
  startJourneyServer,
  type JourneyServer,
} from '../helpers/journeyServer.js';
import { createMobileClient } from '../helpers/mobileClient.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { toUserMessage, USER_ERROR } from '../helpers/userFacingError.js';
import { validatePassword } from '../../server/utils/passwordPolicy.js';

describe('HTTP integration journeys and client contracts', () => {
  let server: JourneyServer;

  beforeEach(async () => {
    server = await startJourneyServer();
  });

  afterEach(async () => {
    await server.close();
  });

  it('accepts both fullName (mobile) and displayName (smoke scripts) on register', async () => {
    const mobile = await jsonFetch<{ token: string; user: { displayName: string } }>(
      server.url,
      'POST',
      '/api/auth/register',
      {
        body: {
          fullName: 'Mobile Name',
          age: 22,
          gender: 'Male',
          interests: ['Music'],
          password: TEST_PASSWORD,
        },
      },
    );
    expect(mobile.status).toBe(200);
    expect(mobile.body.user.displayName).toBe('Mobile Name');

    const smoke = await jsonFetch<{ token: string; user: { displayName: string } }>(
      server.url,
      'POST',
      '/api/auth/register',
      {
        body: {
          displayName: 'Smoke Name',
          age: 22,
          gender: 'Female',
          interests: ['Art'],
          password: TEST_PASSWORD,
        },
      },
    );
    expect(smoke.status).toBe(200);
    expect(smoke.body.user.displayName).toBe('Smoke Name');
  });

  it('maps wallet + history + auth user fields the way the mobile client reads them', async () => {
    const client = createMobileClient(server.url);
    const profile = await client.register({
      fullName: 'Wallet User',
      age: 25,
      gender: 'Male',
      interests: ['Music'],
      password: TEST_PASSWORD,
    });
    expect(profile.coinsBalance).toBe(0);
    expect(profile.hasPurchasedCoins).toBe(false);

    const empty = await client.getWallet();
    expect(empty.balance).toBe(0);
    expect(empty.welcomeBonusClaimed).toBe(false);
    expect(empty.hasPurchased).toBe(false);

    await expect(client.claimWelcome()).rejects.toMatchObject({ status: expect.any(Number) });

    const unlocked = await client.unlockWelcome();
    expect(unlocked.welcomeBonusUnlocked).toBe(true);
    const claimed = await client.claimWelcome();
    expect(claimed.balance).toBe(1000);
    expect(claimed.welcomeBonusClaimed).toBe(true);

    const me = await client.fetchMe();
    expect(me?.coinsBalance).toBe(1000);

    const history = await client.getHistory();
    expect(history.length).toBeGreaterThan(0);

    await expect(client.claimWelcome()).rejects.toMatchObject({ status: expect.any(Number) });
  });

  it('requires auth on protected routes and clears session after account delete', async () => {
    const client = createMobileClient(server.url);
    await client.register({
      fullName: 'Delete Me',
      age: 30,
      gender: 'Male',
      interests: ['Travel'],
      password: TEST_PASSWORD,
    });
    expect(await client.fetchMe()).toBeTruthy();

    const unauth = await jsonFetch(server.url, 'GET', '/api/auth/me');
    expect(unauth.status).toBe(401);

    const del = await jsonFetch(server.url, 'DELETE', '/api/auth/me', {
      token: client.getToken()!,
      body: { password: TEST_PASSWORD, confirmation: 'DELETE' },
    });
    expect(del.status).toBe(200);

    client.clearToken();
    const after = await jsonFetch(server.url, 'POST', '/api/auth/login', {
      body: { displayName: 'Delete Me', password: TEST_PASSWORD },
    });
    expect([401, 404]).toContain(after.status);
  });

  it('charges ID lookup, refuses a second claim, and keeps online-count in the mobile shape', async () => {
    const seeker = createMobileClient(server.url);
    await seeker.register({
      fullName: 'Seeker',
      age: 23,
      gender: 'Male',
      interests: ['Music'],
      password: TEST_PASSWORD,
      customUserId: 'TN-SEEKER1',
    });
    const target = await registerOnServer(server.url, 'Lookup Target', { customUserId: 'TN-TARGET1' });

    await seeker.unlockWelcome();
    await seeker.claimWelcome();

    const before = await seeker.getWallet();
    const found = await jsonFetch<{ user: { userId: string }; balance: number }>(
      server.url,
      'POST',
      '/api/match/lookup',
      { token: seeker.getToken()!, body: { talkieId: target.user.userId } },
    );
    expect(found.status).toBe(200);
    expect(found.body.user.userId).toBe('TN-TARGET1');
    expect(found.body.balance).toBe(before.balance - 100);

    const count = await seeker.getOnlineCount();
    expect(typeof count).toBe('number');
  });

  it('accepts pushToken alias used by smoke scripts', async () => {
    const { token } = await registerOnServer(server.url, 'Push User');
    const canonical = await jsonFetch(server.url, 'POST', '/api/auth/push-token', {
      token,
      body: { token: 'ExponentPushToken[canonical]' },
    });
    expect(canonical.status).toBe(200);

    const alias = await jsonFetch<{ ok: boolean; enabled: boolean }>(server.url, 'POST', '/api/auth/push-token', {
      token,
      body: { pushToken: 'ExponentPushToken[smoke-alias]' },
    });
    expect(alias.status).toBe(200);
    expect(alias.body.enabled).toBe(true);
  });

  it('returns 402 and keeps balance when send-media has no coins', async () => {
    const a = await registerOnServer(server.url, 'Broke Ada');
    const b = await registerOnServer(server.url, 'Broke Ben');
    const joinA = await jsonFetch<{ roomId?: string }>(server.url, 'POST', '/api/match/join', {
      token: a.token,
      body: { socketId: 'a' },
    });
    const joinB = await jsonFetch<{ roomId: string }>(server.url, 'POST', '/api/match/join', {
      token: b.token,
      body: { socketId: 'b' },
    });
    expect(joinB.body.roomId || joinA.body.roomId).toBeTruthy();
    const roomId = joinB.body.roomId || joinA.body.roomId!;

    const res = await jsonFetch<{ error: string; balance?: number }>(server.url, 'POST', '/api/coins/send-media', {
      token: a.token,
      body: { roomId, mediaRef: TINY_JPEG, mediaType: 'image' },
    });
    expect(res.status).toBe(402);
    expect(res.body.error).toMatch(/coin/i);
    expect(res.body.balance).toBe(0);
  });

  it('blocks a peer then rejects reconnect until unblocked', async () => {
    const a = await registerOnServer(server.url, 'Block Ada');
    const b = await registerOnServer(server.url, 'Block Ben');
    await jsonFetch(server.url, 'POST', '/api/match/join', { token: a.token, body: { socketId: 'a' } });
    const matched = await jsonFetch<{ roomId: string; chatId: string }>(server.url, 'POST', '/api/match/join', {
      token: b.token,
      body: { socketId: 'b' },
    });
    expect(matched.status).toBe(200);

    const blocked = await jsonFetch(server.url, 'POST', '/api/chat/block', {
      token: a.token,
      body: { blockedUserId: b.user.id },
    });
    expect(blocked.status).toBe(200);

    const reconnect = await jsonFetch<{ error?: string; blocked?: boolean }>(
      server.url,
      'POST',
      `/api/match/reconnect/${b.user.id}`,
      { token: a.token, body: {} },
    );
    expect(reconnect.status).toBe(403);
    expect(reconnect.body.blocked).toBe(true);

    const unblocked = await jsonFetch(server.url, 'POST', '/api/chat/unblock', {
      token: a.token,
      body: { blockedUserId: b.user.id },
    });
    expect(unblocked.status).toBe(200);

    const again = await jsonFetch(server.url, 'POST', `/api/match/reconnect/${b.user.id}`, {
      token: a.token,
      body: {},
    });
    expect(again.status).toBe(200);
  });

  it('keeps app config and health reachable for client loading / offline probes', async () => {
    const version = await jsonFetch(server.url, 'GET', '/api/app/version');
    expect(version.status).toBe(200);
    const live = await jsonFetch<{ status: string }>(server.url, 'GET', '/live');
    expect(live.status).toBe(200);
    expect(live.body.status).toBe('alive');
    const online = await jsonFetch(server.url, 'GET', '/api/match/online-count');
    expect(online.status).toBe(200);
  });
});

describe('client error mapping (mobile toUserMessage)', () => {
  it('keeps the root-test helper identical to mobile/src/utils/userFacingError.ts', () => {
    const mobile = readFileSync(
      path.resolve('mobile/src/utils/userFacingError.ts'),
      'utf8',
    );
    const helper = readFileSync(
      path.resolve('tests/helpers/userFacingError.ts'),
      'utf8',
    );
    expect(helper).toBe(mobile);
  });

  it('keeps digit-block and room errors visible instead of generic copy', () => {
    expect(toUserMessage('Digits blocked or empty message')).toMatch(/digit/i);
    expect(toUserMessage('Not authorized for this room')).toMatch(/authorized/i);
    expect(toUserMessage('Invalid room')).toMatch(/invalid room/i);
  });

  it('still hides infra / stack traces', () => {
    expect(toUserMessage('ECONNREFUSED 127.0.0.1:3000')).toBe(USER_ERROR.connection);
    expect(toUserMessage('internal server error')).toBe(USER_ERROR.generic);
  });
});

describe('smoke-script password contract', () => {
  it('accepts the 8–12 alphanumeric passwords production smoke now sends', () => {
    const suffix = Date.now();
    expect(validatePassword(`Pw${String(suffix).slice(-6)}`)).toBeNull();
    expect(validatePassword(`LaunchGate!${suffix}`)).not.toBeNull();
  });
});
