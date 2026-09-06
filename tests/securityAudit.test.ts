import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import { sendRouteError } from '../server/middleware/errors.js';
import { sanitizeForLog, REDACTED } from '../server/logging/sanitize.js';
import { LOGIN_FAILED_MESSAGE, loginUser } from '../server/services/authService.js';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import { signToken, verifyToken } from '../server/middleware/auth.js';
import { createAppChecker, api, registerUser, TEST_PASSWORD } from './helpers/appFactory.js';

describe('security audit regressions', () => {
  it('sendRouteError hides SQL password failures from clients', () => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const res = { status } as unknown as express.Response;
    sendRouteError(
      res,
      new Error('password authentication failed for user talkienest'),
      'Lookup failed',
      500,
    );
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({ error: 'Lookup failed' });
  });

  it('redacts phone numbers in logs', () => {
    const out = sanitizeForLog({ phone: '+923001234567', note: 'ok' });
    expect(out.phone).toBe(REDACTED);
    expect(out.note).toBe('ok');
  });

  it('login uses the same failure for unknown user and wrong password', async () => {
    const user = memoryStore.register({
      fullName: 'EnumUser',
      age: 22,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword(TEST_PASSWORD),
    });
    await expect(loginUser('NoSuchUserName', TEST_PASSWORD)).rejects.toThrow(LOGIN_FAILED_MESSAGE);
    await expect(loginUser(user.display_name, 'Wrong9999')).rejects.toThrow(LOGIN_FAILED_MESSAGE);
  });

  it('deleted accounts cannot use leftover JWTs', async () => {
    const app = createAppChecker();
    const { token, user } = await registerUser(app, 'Deleted Jwt');
    memoryStore.deleteUser(user.id);
    const me = await api(app, 'GET', '/api/auth/me', { token });
    expect(me.status).toBe(401);
  });

  it('rejects unsigned none-algorithm tokens', () => {
    const none = [
      Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
      Buffer.from(JSON.stringify({ id: 'forged' })).toString('base64url'),
      '',
    ].join('.');
    expect(verifyToken(none)).toBeNull();
    const good = signToken({ id: 'x', userId: 'TN-X', displayName: 'X' });
    expect(verifyToken(good)?.displayName).toBe('X');
  });

  it('legacy GET lookup charges coins instead of enumerating for free', async () => {
    const app = createAppChecker();
    const owner = await registerUser(app, 'Lookup Owner', { customUserId: 'TN-SEC01' });
    const seeker = await registerUser(app, 'Lookup Seeker');
    const poor = await api(app, 'GET', `/api/match/lookup/${owner.user.userId}`, { token: seeker.token });
    expect(poor.status).toBe(402);
  });
});
