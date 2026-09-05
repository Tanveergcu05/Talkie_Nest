import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { hashPassword } from '../server/utils/password.js';
import { setUseMemoryStoreForTests } from '../server/store/memory.js';
import { requestApp } from './helpers/http.js';

const TEST_JWT_SECRET = 'test-jwt-secret-at-least-32-characters-long';
const TEST_ADMIN_KEY = 'test-admin-key-16ch';

/**
 * Keep env mutations isolated — other files run in parallel workers,
 * but within this file afterEach restores env so reloads stay consistent.
 */
describe('coins route security', () => {
  const originalEnv = process.env.NODE_ENV;
  const originalJwt = process.env.JWT_SECRET;
  const originalAdmin = process.env.ADMIN_KEY;
  const originalCors = process.env.CORS_ORIGIN;

  beforeAll(() => {
    setUseMemoryStoreForTests(true);
  });

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    process.env.JWT_SECRET = originalJwt;
    process.env.ADMIN_KEY = originalAdmin;
    process.env.CORS_ORIGIN = originalCors;
    vi.resetModules();
  });

  async function buildCoinsApp(nodeEnv: string) {
    process.env.NODE_ENV = nodeEnv;
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.ADMIN_KEY = TEST_ADMIN_KEY;
    if (nodeEnv === 'production') {
      process.env.CORS_ORIGIN = 'https://test.example.com';
    } else {
      delete process.env.CORS_ORIGIN;
    }

    vi.resetModules();

    const { memoryStore, setUseMemoryStoreForTests } = await import('../server/store/memory.js');
    setUseMemoryStoreForTests(true);

    const user = memoryStore.register({
      fullName: 'CoinTester',
      age: 25,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });

    // Sign with the same secret auth middleware will load via env
    const token = jwt.sign(
      { id: user.id, userId: user.user_id, displayName: user.display_name },
      TEST_JWT_SECRET,
      { expiresIn: '1h' },
    );

    const { default: coinRoutes } = await import('../server/routes/coins.js');

    const app = express();
    app.use(express.json());
    app.use('/api/coins', coinRoutes);
    return { app, token };
  }

  it('blocks POST /api/coins/load in production', async () => {
    const { app, token } = await buildCoinsApp('production');
    const res = await requestApp<{ error: string }>(app, 'POST', '/api/coins/load', {
      headers: { Authorization: `Bearer ${token}` },
      body: { amount: 500 },
    });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/not available/i);
  });

  it('allows POST /api/coins/load in development', async () => {
    const { app, token } = await buildCoinsApp('development');
    const res = await requestApp<{ balance: number }>(app, 'POST', '/api/coins/load', {
      headers: { Authorization: `Bearer ${token}` },
      body: { amount: 500 },
    });
    expect(res.status).toBe(200);
    expect(res.body.balance).toBe(500);
  });

  it('requires auth for verify-purchase', async () => {
    const { app } = await buildCoinsApp('development');
    const res = await requestApp<{ error: string }>(app, 'POST', '/api/coins/verify-purchase', {
      body: { productId: 'coins_500', purchaseToken: 'dev_sim_x', platform: 'android' },
    });
    expect(res.status).toBe(401);
  });

  it('blocks client ad-reward claims in production without SSV', async () => {
    const { app, token } = await buildCoinsApp('production');
    const res = await requestApp<{ error: string }>(app, 'POST', '/api/coins/ad-reward', {
      headers: { Authorization: `Bearer ${token}` },
      body: {},
    });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/server-side verification/i);
  });
});
