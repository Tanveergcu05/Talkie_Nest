import { useMemoryStore } from '../store/memory.js';
import { getPool } from './pool.js';
import { getRedis } from '../redis/client.js';

export async function checkDatabaseHealth(): Promise<boolean> {
  if (useMemoryStore) return false;
  await getPool().query('SELECT 1');
  return true;
}

export async function checkRedisHealth(): Promise<boolean> {
  if (useMemoryStore) return false;
  const redis = getRedis();
  const pong = await redis.ping();
  return pong === 'PONG';
}
