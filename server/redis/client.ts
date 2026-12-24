import Redis from 'ioredis';
import { env } from '../config/env.js';

let redis: Redis | null = null;

export function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
      lazyConnect: true,
    });
  }
  return redis;
}

export async function connectRedis(): Promise<void> {
  const client = getRedis();
  if (client.status !== 'ready') await client.connect();
  await client.ping();
}

export const KEYS = {
  matchQueue: 'match:queue:all',
  /** Sorted set: user id -> time (ms) until which the user counts as online. */
  presence: 'presence:online',
  room: (roomId: string) => `room:${roomId}`,
  cooldown: (a: string, b: string) => {
    const [x, y] = [a, b].sort();
    return `cooldown:${x}:${y}`;
  },
  /** Sorted set: socket id -> time (ms) until which that connection counts as open. */
  connections: (userId: string) => `presence:sockets:${userId}`,
  busy: (userId: string) => `user:busy:${userId}`,
  queueWait: (userId: string) => `queue:wait:${userId}`,
  /** Set while a user's last connection has just closed and may still come back. */
  away: (userId: string) => `presence:away:${userId}`,
};
