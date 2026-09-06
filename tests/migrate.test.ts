import fs from 'fs';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { runMigrations, resetDatabaseForTests } from '../server/db/migrate.js';
import { pool as appPool } from '../server/db/pool.js';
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
import { WELCOME_COINS } from '../server/constants/coins.js';

const TEST_DB_URL = process.env.TEST_DATABASE_URL
  || 'postgresql://talkienest:talkienest@localhost:5432/talkienest_test';
const APP_DB_URL = process.env.DATABASE_URL
  || 'postgresql://talkienest:talkienest@localhost:5432/talkienest';
const MIGRATIONS_DIR = path.join(process.cwd(), 'server', 'db', 'migrations');
const LEGACY_MIGRATION_FILES = [
  '001_initial.sql',
  '002_coins_welcome.sql',
  '003_password.sql',
  '004_verification.sql',
  '005_product_ready.sql',
  '006_push_token.sql',
];

function listMigrationFiles(): string[] {
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

let testPool: pg.Pool | null = null;

async function canConnect(url: string): Promise<boolean> {
  const probe = new pg.Pool({ connectionString: url });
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

let testUserSeq = 0;

async function createTestUser(db: pg.Pool): Promise<string> {
  testUserSeq += 1;
  const suffix = `${Date.now()}-${testUserSeq}-${Math.random().toString(36).slice(2, 8)}`;
  const result = await db.query<{ id: string }>(
    `INSERT INTO users (user_id, display_name, gender, age, interests, coins_balance)
     VALUES ($1, $2, $3, $4, $5::jsonb, 0)
     RETURNING id`,
    [`TN-TEST-${suffix}`, `Test User ${suffix}`, 'Male', 25, JSON.stringify(['Music'])],
  );
  return result.rows[0].id;
}

let postgresAvailable = await canConnect(TEST_DB_URL);
if (!postgresAvailable) {
  try {
    await ensureTestDatabase();
    postgresAvailable = await canConnect(TEST_DB_URL);
  } catch {
    postgresAvailable = false;
  }
}

const appPostgresAvailable = await canConnect(APP_DB_URL);

describe('database migrations', () => {
  beforeAll(async () => {
    if (!postgresAvailable) return;
    testPool = new pg.Pool({ connectionString: TEST_DB_URL });
    setUseMemoryStoreForTests(false);
  });

  afterAll(async () => {
    setUseMemoryStoreForTests(true);
    if (testPool) await testPool.end();
  });

  it.skipIf(!postgresAvailable)('applies all migrations on a fresh database', async () => {
    await resetDatabaseForTests(testPool!);
    const applied = await runMigrations(testPool!);
    const migrationFiles = listMigrationFiles();

    expect(applied).toEqual(migrationFiles);
    expect(applied).toContain('010_admin_audit_log.sql');
    expect(applied).toContain('015_display_name_changed_at.sql');

    const tables = await testPool!.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
       ORDER BY table_name`,
    );
    const names = tables.rows.map((r) => r.table_name);
    expect(names).toContain('schema_migrations');
    expect(names).toContain('users');
    expect(names).toContain('coin_transactions');
    expect(names).toContain('purchase_receipts');
    expect(names).toContain('app_settings');

    const migrations = await testPool!.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename',
    );
    expect(migrations.rows.map((r) => r.filename)).toEqual(migrationFiles);
  });

  it.skipIf(!postgresAvailable)('is idempotent on an already-migrated database', async () => {
    const first = await runMigrations(testPool!);
    const second = await runMigrations(testPool!);
    expect(first.length).toBe(0);
    expect(second.length).toBe(0);
  });

  it.skipIf(!postgresAvailable)('bootstraps legacy databases without re-running old migrations', async () => {
    await resetDatabaseForTests(testPool!);
    for (const filename of LEGACY_MIGRATION_FILES) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf8');
      await testPool!.query(sql);
    }

    const applied = await runMigrations(testPool!);
    expect(applied).toContain('010_admin_audit_log.sql');
    expect(applied).toContain('015_display_name_changed_at.sql');
    expect(applied).not.toContain('001_initial.sql');
    expect(applied).not.toContain('006_push_token.sql');

    const recorded = await testPool!.query<{ filename: string }>(
      'SELECT filename FROM schema_migrations ORDER BY filename',
    );
    expect(recorded.rows.map((r) => r.filename)).toEqual(listMigrationFiles());
  });

  it.skipIf(!postgresAvailable)('sets coins_balance default to 0 for new users', async () => {
    const result = await testPool!.query<{ column_default: string | null }>(
      `SELECT column_default FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'coins_balance'`,
    );
    expect(result.rows[0]?.column_default).toContain('0');

    const user = await testPool!.query<{ coins_balance: number }>(
      `INSERT INTO users (user_id, display_name) VALUES ($1, $2) RETURNING coins_balance`,
      [`TN-DEF-${Date.now()}`, 'Default User'],
    );
    expect(user.rows[0].coins_balance).toBe(0);
  });
});

describe('coinService (PostgreSQL)', () => {
  beforeAll(async () => {
    if (!appPostgresAvailable) return;
    await runMigrations(appPool);
    setUseMemoryStoreForTests(false);
  });

  afterAll(() => {
    setUseMemoryStoreForTests(true);
  });

  it.skipIf(!appPostgresAvailable)('unlocks and claims welcome bonus', async () => {
    const userId = await createTestUser(appPool);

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

  it.skipIf(!appPostgresAvailable)('prevents welcome bonus claim before unlock', async () => {
    const userId = await createTestUser(appPool);
    const result = await claimWelcomeBonus(userId);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Continue');
  });

  it.skipIf(!appPostgresAvailable)('claims daily reward once per day', async () => {
    const userId = await createTestUser(appPool);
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
