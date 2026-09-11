import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { runMigrations, resetDatabaseForTests } from '../server/db/migrate.js';
import { setPoolForTests } from '../server/db/pool.js';
import { setUseMemoryStoreForTests } from '../server/store/memory.js';
import {
  claimAdReward,
  claimDailyReward,
  claimWelcomeBonus,
  deductCoins,
  getBalance,
  getWalletInfo,
  hasClaimedWelcome,
  hasUnlockedWelcome,
  transferGift,
  unlockWelcomeBonus,
} from '../server/services/coinService.js';
import { WELCOME_COINS } from '../server/constants/coins.js';

const TEST_DB_URL = process.env.TEST_DATABASE_URL
  || 'postgresql://talkienest:talkienest@localhost:5432/talkienest_test';

const MIGRATIONS_DIR = path.resolve(__dirname, '../server/db/migrations');
const EXPECTED_MIGRATION_COUNT = fs
  .readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith('.sql')).length;

let pool: pg.Pool | null = null;
let postgresAvailable = false;
let previousPool: pg.Pool | null = null;

async function canConnect(): Promise<boolean> {
  const probe = new pg.Pool({ connectionString: TEST_DB_URL });
  try {
    await probe.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await probe.end();
  }
}

async function ensureTestDatabase(): Promise<void> {
  const adminUrl = TEST_DB_URL.replace(/\/[^/]+$/, '/postgres');
  const admin = new pg.Pool({ connectionString: adminUrl });
  try {
    const dbName = new URL(TEST_DB_URL).pathname.replace(/^\//, '');
    const exists = await admin.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName],
    );
    if (exists.rowCount === 0) {
      await admin.query(`CREATE DATABASE ${dbName}`);
    }
  } finally {
    await admin.end();
  }
}

async function createTestUser(): Promise<string> {
  const result = await pool!.query<{ id: string }>(
    `INSERT INTO users (user_id, display_name, gender, age, interests, coins_balance)
     VALUES ($1, $2, $3, $4, $5::jsonb, 0)
     RETURNING id`,
    [`TN-TEST-${Date.now()}`, `Test User ${Date.now()}`, 'Male', 25, JSON.stringify(['Music'])],
  );
  return result.rows[0].id;
}

/** Vitest evaluates it.skipIf() at load time — probe Postgres in beforeAll, then skip at runtime. */
function skipWithoutPostgres(skip: () => void): boolean {
  if (!postgresAvailable || !pool) {
    skip();
    return true;
  }
  return false;
}

describe('database migrations', () => {
  beforeAll(async () => {
    postgresAvailable = await canConnect();
    if (!postgresAvailable) {
      try {
        await ensureTestDatabase();
        postgresAvailable = await canConnect();
      } catch {
        postgresAvailable = false;
      }
    }
    if (!postgresAvailable) return;

    pool = new pg.Pool({ connectionString: TEST_DB_URL });
    previousPool = setPoolForTests(pool);
    setUseMemoryStoreForTests(false);
  });

  it('applies all migrations on a fresh database', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    await resetDatabaseForTests(pool!);
    const applied = await runMigrations(pool!);

    expect(applied.length).toBeGreaterThan(0);
    expect(applied).toContain('010_admin_audit_log.sql');
    expect(applied).toContain('016_unique_display_name.sql');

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
    expect(migrations.rowCount).toBe(EXPECTED_MIGRATION_COUNT);
  });

  it('is idempotent on an already-migrated database', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const first = await runMigrations(pool!);
    const second = await runMigrations(pool!);
    expect(first.length).toBe(0);
    expect(second.length).toBe(0);
  });

  it('bootstraps legacy databases without re-running old migrations', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    await resetDatabaseForTests(pool!);

    const files = fs.readdirSync(MIGRATIONS_DIR)
      .filter((file) => file.endsWith('.sql'))
      .sort();
    const legacyFiles = files.filter((file) => {
      const n = Number.parseInt(file.slice(0, 3), 10);
      return n >= 1 && n <= 6;
    });
    for (const file of legacyFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      await pool!.query(sql);
    }

    const applied = await runMigrations(pool!);
    expect(applied).toContain('010_admin_audit_log.sql');
    expect(applied).toContain('016_unique_display_name.sql');
    expect(applied).not.toContain('001_initial.sql');
    expect(applied).not.toContain('006_push_token.sql');

    const recorded = await pool!.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename',
    );
    expect(recorded.rowCount).toBe(EXPECTED_MIGRATION_COUNT);
  });

  it('sets coins_balance default to 0 for new users', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const result = await pool!.query<{ column_default: string | null }>(
      `SELECT column_default FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'coins_balance'`,
    );
    expect(result.rows[0]?.column_default).toContain('0');

    const user = await pool!.query<{ coins_balance: number }>(
      `INSERT INTO users (user_id, display_name) VALUES ($1, $2) RETURNING coins_balance`,
      [`TN-DEF-${Date.now()}`, `Default User ${Date.now()}`],
    );
    expect(user.rows[0].coins_balance).toBe(0);
  });

  it('enforces unique display names', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await pool!.query(
      `INSERT INTO users (user_id, display_name) VALUES ($1, $2)`,
      [`TN-DN-A-${stamp}`, `DupName ${stamp}`],
    );
    await expect(
      pool!.query(
        `INSERT INTO users (user_id, display_name) VALUES ($1, $2)`,
        [`TN-DN-B-${stamp}`, `DupName ${stamp}`],
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });
});

describe('coinService (PostgreSQL)', () => {
  beforeAll(async () => {
    if (!postgresAvailable || !pool) return;
    await runMigrations(pool);
    setUseMemoryStoreForTests(false);
  });

  it('unlocks and claims welcome bonus', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const userId = await createTestUser();

    expect(await hasUnlockedWelcome(userId)).toBe(false);
    expect(await unlockWelcomeBonus(userId)).toBe(true);
    expect(await hasUnlockedWelcome(userId)).toBe(true);
    expect(await unlockWelcomeBonus(userId)).toBe(false);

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

  it('prevents welcome bonus claim before unlock', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const userId = await createTestUser();
    const result = await claimWelcomeBonus(userId);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Continue');
  });

  it('claims daily reward once per day', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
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

  it('serializes concurrent deductCoins so the balance cannot go negative', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const userId = await createTestUser();
    await pool!.query('UPDATE users SET coins_balance = 100 WHERE id = $1', [userId]);

    const [a, b] = await Promise.all([
      deductCoins(userId, 80, 'race-a'),
      deductCoins(userId, 80, 'race-b'),
    ]);
    const wins = [a, b].filter((r) => r.ok);
    expect(wins).toHaveLength(1);
    expect(await getBalance(userId)).toBe(20);
  });

  it('serializes concurrent welcome-bonus claims', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const userId = await createTestUser();
    await unlockWelcomeBonus(userId);

    const [a, b] = await Promise.all([
      claimWelcomeBonus(userId),
      claimWelcomeBonus(userId),
    ]);
    expect([a, b].filter((r) => r.ok)).toHaveLength(1);
    expect(await getBalance(userId)).toBe(WELCOME_COINS);
    expect(await hasClaimedWelcome(userId)).toBe(true);
  });

  it('locks both sides of a gift transfer', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const senderId = await createTestUser();
    const receiverId = await createTestUser();
    await pool!.query('UPDATE users SET coins_balance = 200 WHERE id = $1', [senderId]);

    const result = await transferGift(senderId, receiverId, 80);
    expect(result.ok).toBe(true);
    expect(result.balance).toBe(120);
    expect(result.receiverBalance).toBe(80);
    expect(await getBalance(senderId)).toBe(120);
    expect(await getBalance(receiverId)).toBe(80);
  });

  it('serializes concurrent ad-reward claims past the cooldown', async ({ skip }) => {
    if (skipWithoutPostgres(skip)) return;
    const userId = await createTestUser();
    const [a, b] = await Promise.all([
      claimAdReward(userId),
      claimAdReward(userId),
    ]);
    expect([a, b].filter((r) => r.ok)).toHaveLength(1);
    expect(await getBalance(userId)).toBe(50);
  });
});

afterAll(async () => {
  if (previousPool) {
    setPoolForTests(previousPool);
    previousPool = null;
  }
  setUseMemoryStoreForTests(true);
  if (pool) {
    await pool.end();
    pool = null;
  }
});
