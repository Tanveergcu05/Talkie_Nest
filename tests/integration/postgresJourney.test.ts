import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { runMigrations } from '../../server/db/migrate.js';
import { setUseMemoryStoreForTests } from '../../server/store/memory.js';
import express from 'express';
import authRoutes from '../../server/routes/auth.js';
import coinRoutes from '../../server/routes/coins.js';
import { markServerReady } from '../../server/logging/startup.js';
import { env } from '../../server/config/env.js';
import { requestApp } from '../helpers/http.js';
import { TEST_PASSWORD } from '../helpers/appFactory.js';

const APP_DB_URL = process.env.DATABASE_URL || env.databaseUrl;

let pool: pg.Pool | null = null;
let postgresAvailable = false;

async function canConnect(): Promise<boolean> {
  const probe = new pg.Pool({ connectionString: APP_DB_URL });
  try {
    await probe.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await probe.end();
  }
}

describe('PostgreSQL persistence journeys', () => {
  beforeAll(async () => {
    postgresAvailable = await canConnect();
    if (!postgresAvailable) return;
    pool = new pg.Pool({ connectionString: APP_DB_URL });
    setUseMemoryStoreForTests(false);
    markServerReady();
    await runMigrations();
  });

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it.skipIf(!postgresAvailable)('persists register → login → wallet claim across a new HTTP client', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);
    app.use('/api/coins', coinRoutes);

    const name = `Pg User ${Date.now()}`;
    const registered = await requestApp<{ token: string; user: { id: string; displayName: string } }>(
      app,
      'POST',
      '/api/auth/register',
      {
        body: {
          fullName: name,
          age: 25,
          gender: 'Male',
          interests: ['Music'],
          password: TEST_PASSWORD,
        },
      },
    );
    expect(registered.status).toBe(200);
    const userId = registered.body.user.id;

    const row = await pool!.query('SELECT display_name, coins_balance FROM users WHERE id = $1', [userId]);
    expect(row.rows[0].display_name).toBe(name);
    expect(Number(row.rows[0].coins_balance)).toBe(0);

    await requestApp(app, 'POST', '/api/coins/unlock-welcome', {
      headers: { Authorization: `Bearer ${registered.body.token}` },
      body: {},
    });
    const claimed = await requestApp<{ balance: number }>(app, 'POST', '/api/coins/claim-welcome', {
      headers: { Authorization: `Bearer ${registered.body.token}` },
      body: {},
    });
    expect(claimed.status).toBe(200);
    expect(claimed.body.balance).toBe(1000);

    const persisted = await pool!.query(
      'SELECT coins_balance, welcome_bonus_claimed FROM users WHERE id = $1',
      [userId],
    );
    expect(Number(persisted.rows[0].coins_balance)).toBe(1000);
    expect(persisted.rows[0].welcome_bonus_claimed).toBe(true);

    const login = await requestApp<{ token: string; user: { coinsBalance: number } }>(
      app,
      'POST',
      '/api/auth/login',
      { body: { displayName: name, password: TEST_PASSWORD } },
    );
    expect(login.status).toBe(200);
    expect(login.body.user.coinsBalance).toBe(1000);
  });
});
