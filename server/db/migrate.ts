import fs from 'fs';
import path from 'path';
import pg from 'pg';
import { getPool } from './pool.js';
import { logger } from '../logging/logger.js';
import { isExecutedDirectly, moduleDirectory } from '../utils/moduleRefs.js';

const MIGRATIONS_TABLE = 'schema_migrations';

function resolveMigrationsDir(): string {
  const moduleDir = moduleDirectory(import.meta.url);
  const candidates = [
    path.join(moduleDir, 'migrations'),
    path.join(process.cwd(), 'server', 'db', 'migrations'),
    path.join(process.cwd(), 'dist', 'db', 'migrations'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  throw new Error(`Migrations directory not found. Tried: ${candidates.join(', ')}`);
}

function listMigrationFiles(migrationsDir: string): string[] {
  return fs.readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

async function ensureMigrationsTable(client: pg.PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function getAppliedMigrations(client: pg.PoolClient): Promise<Set<string>> {
  const result = await client.query<{ filename: string }>(
    `SELECT filename FROM ${MIGRATIONS_TABLE} ORDER BY filename`,
  );
  return new Set(result.rows.map((r) => r.filename));
}

async function tableExists(client: pg.PoolClient, tableName: string): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name = $1
     ) AS exists`,
    [tableName],
  );
  return result.rows[0]?.exists ?? false;
}

async function columnExists(client: pg.PoolClient, tableName: string, columnName: string): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
     ) AS exists`,
    [tableName, columnName],
  );
  return result.rows[0]?.exists ?? false;
}

/** Infer already-applied migrations for databases created before schema_migrations existed. */
async function detectLegacyApplied(client: pg.PoolClient, filename: string): Promise<boolean> {
  switch (filename) {
    case '001_initial.sql':
      // Must await: a Promise is always truthy, so `tableExists() && tableExists()` never checks both.
      return (await tableExists(client, 'users')) && (await tableExists(client, 'messages'));
    case '002_coins_welcome.sql':
      return tableExists(client, 'coin_transactions');
    case '003_password.sql':
      return columnExists(client, 'users', 'password_hash');
    case '004_verification.sql':
      return (await columnExists(client, 'users', 'is_verified'))
        && (await columnExists(client, 'users', 'verification_id_card'));
    case '005_product_ready.sql':
      return tableExists(client, 'blocked_users');
    case '006_push_token.sql':
      return columnExists(client, 'users', 'push_token');
    case '007_welcome_bonus_receipts.sql':
      return columnExists(client, 'users', 'welcome_bonus_unlocked');
    case '008_verification_status.sql':
      return columnExists(client, 'users', 'verification_status');
    case '009_video_content_type.sql': {
      const result = await client.query<{ def: string | null }>(
        `SELECT pg_get_constraintdef(oid) AS def
         FROM pg_constraint
         WHERE conname = 'messages_content_type_check'`,
      );
      const def = result.rows[0]?.def ?? '';
      return def.includes('video');
    }
    case '010_admin_audit_log.sql':
      return tableExists(client, 'admin_audit_log');
    case '011_audio_content_type.sql': {
      const result = await client.query<{ def: string | null }>(
        `SELECT pg_get_constraintdef(oid) AS def
         FROM pg_constraint
         WHERE conname = 'messages_content_type_check'`,
      );
      const def = result.rows[0]?.def ?? '';
      return def.includes('audio');
    }
    case '012_flagged_until.sql':
      return columnExists(client, 'users', 'flagged_until');
    case '013_verification_steps.sql':
      return columnExists(client, 'users', 'verification_phone_verified_at');
    case '014_app_settings.sql':
      return tableExists(client, 'app_settings');
    default:
      return false;
  }
}

async function bootstrapLegacyMigrations(
  client: pg.PoolClient,
  files: string[],
): Promise<void> {
  const applied = await getAppliedMigrations(client);
  if (applied.size > 0) return;

  const hasUsers = await tableExists(client, 'users');
  if (!hasUsers) return;

  for (const file of files) {
    if (await detectLegacyApplied(client, file)) {
      await client.query(
        `INSERT INTO ${MIGRATIONS_TABLE} (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING`,
        [file],
      );
      logger.info({ filename: file }, 'Legacy migration recorded');
    }
  }
}

async function applyMigration(
  client: pg.PoolClient,
  migrationsDir: string,
  filename: string,
): Promise<void> {
  const sql = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      `INSERT INTO ${MIGRATIONS_TABLE} (filename) VALUES ($1)`,
      [filename],
    );
    await client.query('COMMIT');
    logger.info({ filename }, 'Migration applied');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

export async function runMigrations(dbPool: pg.Pool = getPool()): Promise<string[]> {
  const migrationsDir = resolveMigrationsDir();
  const files = listMigrationFiles(migrationsDir);
  const client = await dbPool.connect();
  const appliedNow: string[] = [];

  try {
    await ensureMigrationsTable(client);
    await bootstrapLegacyMigrations(client, files);

    const applied = await getAppliedMigrations(client);
    const pending = files.filter((f) => !applied.has(f));

    for (const file of pending) {
      await applyMigration(client, migrationsDir, file);
      appliedNow.push(file);
    }

    if (pending.length === 0) {
      logger.info('Migrations up to date');
    }
  } finally {
    client.release();
  }

  return appliedNow;
}

export async function resetDatabaseForTests(dbPool: pg.Pool): Promise<void> {
  await dbPool.query('DROP SCHEMA public CASCADE');
  await dbPool.query('CREATE SCHEMA public');
  await dbPool.query('GRANT ALL ON SCHEMA public TO public');
}

if (isExecutedDirectly(import.meta.url)) {
  runMigrations()
    .then(() => { logger.info('Migrations complete'); process.exit(0); })
    .catch((err) => { logger.error({ err }, 'Migration failed'); process.exit(1); });
}
