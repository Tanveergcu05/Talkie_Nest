/** The server keeps running when PostgreSQL closes its connections, as a restart does. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool, query, withTransaction } from '../server/db/pool.js';
import { lockTestDatabase, preparePostgres } from './helpers/postgres.js';

const ready = await preparePostgres();

describe.skipIf(!ready)('database restart', () => {
  let unlock: () => Promise<void>;
  beforeAll(async () => { unlock = await lockTestDatabase(); });
  afterAll(async () => { await pool.end(); await unlock(); });

  const closeOthers = () => query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
     WHERE datname = current_database() AND pid <> pg_backend_pid() AND application_name = 'restart-test'`,
  );
  const mark = "SET application_name = 'restart-test'";

  it('idle connections are replaced', async () => {
    await Promise.all([query(mark), query(mark), query(mark)]);
    const other = await pool.connect();
    await other.query("SET application_name = 'closer'");
    await other.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'restart-test'");
    other.release();
    await new Promise((r) => setTimeout(r, 200));
    expect((await query('SELECT 1 AS n')).rows).toEqual([{ n: 1 }]);
  });

  it('a transaction that is cut off fails alone', async () => {
    await expect(withTransaction(async (client) => {
      await client.query(mark);
      await closeOthers();
      await new Promise((r) => setTimeout(r, 200));
      await client.query('SELECT 1');
    })).rejects.toThrow();
    expect((await query('SELECT 1 AS n')).rows).toEqual([{ n: 1 }]);
  });
});
