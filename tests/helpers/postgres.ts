import pg from 'pg';

/** Same value vitest.config.ts passes to the services as DATABASE_URL. */
export const TEST_DB_URL = process.env.DATABASE_URL!;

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

async function createTestDatabase(): Promise<void> {
  const admin = new pg.Pool({ connectionString: TEST_DB_URL.replace(/\/[^/]+$/, '/postgres') });
  try {
    const dbName = new URL(TEST_DB_URL).pathname.replace(/^\//, '');
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.end();
  }
}

/**
 * True when the test database is reachable (created if missing).
 * Await this at the top level of a test file: skipIf() is evaluated before beforeAll().
 * In CI a missing database is an error, so these tests can never be skipped silently.
 */
export async function preparePostgres(): Promise<boolean> {
  if (await canConnect()) return true;
  try {
    await createTestDatabase();
  } catch {
    // reported below
  }
  if (await canConnect()) return true;
  if (process.env.CI) throw new Error('PostgreSQL is required for database tests in CI');
  return false;
}

/** Test files run in parallel but share one database; hold this lock while using it. */
export async function lockTestDatabase(): Promise<() => Promise<void>> {
  const client = new pg.Client({ connectionString: TEST_DB_URL });
  await client.connect();
  await client.query('SELECT pg_advisory_lock(727274)');
  return () => client.end();
}
