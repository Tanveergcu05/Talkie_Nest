import fs from 'fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

import { runMigrations, resetDatabaseForTests } from '../server/db/migrate.js';
import { setUseMemoryStoreForTests } from '../server/store/memory.js';
import {
  claimDailyReward,
  claimWelcomeBonus,
  getBalance,
  getWalletInfo,
  hasClaimedWelcome,
  hasUnlockedWelcome,
  unlockWelcomeBonus,
} from '../server/services/coinService.js';
import { lockTestDatabase, preparePostgres, TEST_DB_URL } from './helpers/postgres.js';
import { WELCOME_COINS } from '../server/constants/coins.js';

const MIGRATION_COUNT = fs.readdirSync('server/db/migrations').filter((f) => f.endsWith('.sql')).length;

let pool: pg.Pool | null = null;

const postgresAvailable = await preparePostgres();
let unlock: (() => Promise<void>) | null = null;

async function createTestUser(): Promise<string> {
  const result = await pool!.query<{ id: string }>(
    `INSERT INTO users (user_id, display_name, gender, age, interests, coins_balance)
     VALUES ($1, $2, $3, $4, $5::jsonb, 0)
     RETURNING id`,
    [`TN-TEST-${Date.now()}`, `Test User ${Date.now()}`, 'Male', 25, JSON.stringify(['Music'])],
  );
  return result.rows[0].id;
}

afterAll(async () => {
  if (pool) await pool.end();
  await unlock?.();
});

describe('database migrations', () => {
  beforeAll(async () => {
    if (!postgresAvailable) return;

    unlock = await lockTestDatabase();
    pool = new pg.Pool({ connectionString: TEST_DB_URL });
    setUseMemoryStoreForTests(false);
  });

  it.skipIf(!postgresAvailable)('applies all migrations on a fresh database', async () => {
    await resetDatabaseForTests(pool!);
    const applied = await runMigrations(pool!);

    expect(applied.length).toBeGreaterThan(0);
    expect(applied).toContain('010_admin_audit_log.sql');

    const tables = await pool!.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name`,
    );
    const names = tables.rows.map((r) => r.table_name);
    expect(names).toContain('schema_migrations');
    expect(names).toContain('users');
    expect(names).toContain('coin_transactions');
    expect(names).toContain('purchase_receipts');

    const migrations = await pool!.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename',
    );
    expect(migrations.rowCount).toBe(MIGRATION_COUNT);
  });

  it.skipIf(!postgresAvailable)('is idempotent on an already-migrated database', async () => {
    const first = await runMigrations(pool!);
    const second = await runMigrations(pool!);
    expect(first.length).toBe(0);
    expect(second.length).toBe(0);
  });

  it.skipIf(!postgresAvailable)('bootstraps legacy databases without re-running old migrations', async () => {
    await resetDatabaseForTests(pool!);
    // A database from before schema_migrations existed: 001-006 applied by hand.
    const dir = 'server/db/migrations';
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().slice(0, 6)) {
      await pool!.query(fs.readFileSync(`${dir}/${file}`, 'utf8'));
    }

    const applied = await runMigrations(pool!);
    expect(applied).toContain('010_admin_audit_log.sql');
    expect(applied).not.toContain('001_initial.sql');
    expect(applied).not.toContain('006_push_token.sql');

    const recorded = await pool!.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename',
    );
    expect(recorded.rowCount).toBe(MIGRATION_COUNT);
  });

  it.skipIf(!postgresAvailable)('sets coins_balance default to 0 for new users', async () => {
    const result = await pool!.query<{ column_default: string | null }>(
      `SELECT column_default FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'coins_balance'`,
    );
    expect(result.rows[0]?.column_default).toContain('0');

    const user = await pool!.query<{ coins_balance: number }>(
      `INSERT INTO users (user_id, display_name) VALUES ($1, $2) RETURNING coins_balance`,
      [`TN-DEF-${Date.now()}`, 'Default User'],
    );
    expect(user.rows[0].coins_balance).toBe(0);
  });
});

describe('coinService (PostgreSQL)', () => {
  beforeAll(async () => {
    if (!postgresAvailable) return;
    await runMigrations(pool!);
    setUseMemoryStoreForTests(false);
  });

  it.skipIf(!postgresAvailable)('unlocks and claims welcome bonus', async () => {
    const userId = await createTestUser();

    expect(await hasUnlockedWelcome(userId)).toBe(false);
    expect(await unlockWelcomeBonus(userId)).toBe(true);
    expect(await hasUnlockedWelcome(userId)).toBe(true);
    expect(await unlockWelcomeBonus(userId)).toBe(false);

    await pool!.query('UPDATE users SET verification_phone = $2, verification_phone_verified_at = NOW() WHERE id = $1', [userId, '+923001114441']);
    const claimed = await claimWelcomeBonus(userId);
    expect(claimed.ok).toBe(true);
    expect(claimed.balance).toBe(WELCOME_COINS);
    expect(await hasClaimedWelcome(userId)).toBe(true);
    expect(await getBalance(userId)).toBe(WELCOME_COINS);

    const denied = await claimWelcomeBonus(userId);
    expect(denied.ok).toBe(false);
    expect(denied.error).toContain('Already claimed');

    const wallet = await getWalletInfo(userId);
    expect(wallet.welcomeBonusClaimed).toBe(true);
    expect(wallet.welcomeBonusUnlocked).toBe(true);
    expect(wallet.balance).toBe(WELCOME_COINS);
  });

  it.skipIf(!postgresAvailable)('prevents welcome bonus claim before unlock', async () => {
    const userId = await createTestUser();
    const result = await claimWelcomeBonus(userId);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Continue');
  });

  it.skipIf(!postgresAvailable)('claims daily reward once per day', async () => {
    const userId = await createTestUser();
    const first = await claimDailyReward(userId);
    expect(first.ok).toBe(true);
    expect(first.reward).toBe(50);
    expect(first.streak).toBe(1);
    expect(first.balance).toBe(50);

    const second = await claimDailyReward(userId);
    expect(second.ok).toBe(false);
    expect(second.error).toContain('Already claimed today');
  });
});
