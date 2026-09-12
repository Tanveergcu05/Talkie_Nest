import pg from 'pg';
import { env } from '../config/env.js';

let activePool = new pg.Pool({ connectionString: env.databaseUrl });

export function getPool(): pg.Pool {
  return activePool;
}

/** Tests that use TEST_DATABASE_URL must point the shared pool at the same database. */
export function setPoolForTests(next: pg.Pool): pg.Pool {
  const previous = activePool;
  activePool = next;
  return previous;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  return activePool.query<T>(text, params);
}

