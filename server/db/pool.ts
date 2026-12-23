import pg from 'pg';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';

export const pool = new pg.Pool({ connectionString: env.databaseUrl });

/** The pool replaces a lost connection by itself. Without a listener, Node would stop the server. */
const onConnectionLost = (err: Error) => logger.error({ reason: err.message }, 'Database connection lost');
pool.on('error', onConnectionLost);

/** Run fn in one transaction: everything it writes is saved, or nothing is. */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  client.on('error', onConnectionLost);
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.off('error', onConnectionLost);
    client.release();
  }
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params);
}
