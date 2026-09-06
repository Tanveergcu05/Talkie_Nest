import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import { sendRouteError } from '../../server/middleware/errors.js';
import { sanitizeForLog, sanitizeError, REDACTED } from '../../server/logging/sanitize.js';
import { createLimiter, RATE_LIMIT_MESSAGE } from '../../server/middleware/rateLimit.js';
import { outboundFetch } from '../../server/utils/outboundFetch.js';
import { requestApp } from '../helpers/http.js';
import { createAppChecker, api, registerUser, TEST_PASSWORD } from '../helpers/appFactory.js';
import * as authService from '../../server/services/authService.js';

describe('API QA: secrets never leak to clients or logs', () => {
  it('sendRouteError hides SQL / password internals on 500', () => {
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

  it('sanitize redacts tokens, passwords, phones, and Twilio keys', () => {
    const out = sanitizeForLog({
      password: 'Pass1234',
      purchaseToken: 'opaque-token',
      phone: '+923001234567',
      TWILIO_AUTH_TOKEN: 'sid-secret',
      note: 'ok',
    });
    expect(out.password).toBe(REDACTED);
    expect(out.purchaseToken).toBe(REDACTED);
    expect(out.phone).toBe(REDACTED);
    expect(out.TWILIO_AUTH_TOKEN).toBe(REDACTED);
    expect(out.note).toBe('ok');
  });

  it('sanitizeError redacts nested secrets in causes', () => {
    const err = new Error('upstream failed');
    (err as Error & { cause?: unknown }).cause = { authorization: 'Bearer secret.jwt' };
    const out = sanitizeError(err);
    expect((out.cause as { authorization: string }).authorization).toBe(REDACTED);
  });

  it('failed purchase verification does not echo Apple/Google bodies', async () => {
    const app = createAppChecker();
    const { token } = await registerUser(app, 'ApiQa Purchase');
    const res = await api<{ error: string }>(app, 'POST', '/api/coins/verify-purchase', {
      token,
      body: {
        productId: 'not-a-real-sku',
        purchaseToken: 'not-a-real-store-token',
        platform: 'ios',
      },
    });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/itunes|googleapis|BEGIN PRIVATE|secret-apple/i);
  });

  it('register 500 hides postgres password failures from the client', async () => {
    const spy = vi.spyOn(authService, 'registerUser').mockRejectedValueOnce(
      new Error('password authentication failed for user talkienest'),
    );
    const app = createAppChecker();
    const res = await api<{ error: string }>(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'ApiQa Leak',
        age: 22,
        gender: 'Male',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Registration failed');
    expect(JSON.stringify(res.body)).not.toMatch(/talkienest|postgres|authentication failed/i);
  });

  it('login 500 hides database internals (does not 401 on SQL password text)', async () => {
    const spy = vi.spyOn(authService, 'loginUser').mockRejectedValueOnce(
      new Error('password authentication failed for user talkienest'),
    );
    const app = createAppChecker();
    const res = await api<{ error: string }>(app, 'POST', '/api/auth/login', {
      body: { displayName: 'Anyone', password: TEST_PASSWORD },
    });
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Login failed');
    expect(JSON.stringify(res.body)).not.toMatch(/talkienest|authentication failed/i);
  });
});

describe('API QA: 429 rate limiting', () => {
  it('returns JSON 429 with Retry-After when the limiter is active', async () => {
    const app = express();
    app.use(express.json());
    app.use(createLimiter(60_000, 1, false));
    app.post('/limited', (_req, res) => res.json({ ok: true }));

    const first = await requestApp(app, 'POST', '/limited', { body: {} });
    expect(first.status).toBe(200);
    const second = await requestApp<{ error: string }>(app, 'POST', '/limited', { body: {} });
    expect(second.status).toBe(429);
    expect(second.body.error).toBe(RATE_LIMIT_MESSAGE.error);
    expect(second.headers.get('retry-after') || second.headers.get('Retry-After')).toBeTruthy();
  });
});

describe('API QA: outbound timeout / connection failure', () => {
  it('outboundFetch times out hung upstreams', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    await expect(outboundFetch('https://example.invalid/x', {}, 40)).rejects.toThrow(/timed out/i);
    vi.unstubAllGlobals();
  });

  it('outboundFetch maps connection failures without hanging', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('ECONNREFUSED')));
    await expect(outboundFetch('https://example.invalid/x', {}, 200)).rejects.toThrow(/ECONNREFUSED/);
    vi.unstubAllGlobals();
  });
});
