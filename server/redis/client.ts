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
  onlineUsers: 'online:users',
  room: (roomId: string) => `room:${roomId}`,
  roomDeadline: (roomId: string) => `room:deadline:${roomId}`,
  roomGrace: (roomId: string) => `room:grace:${roomId}`,
  roomExt: (roomId: string) => `room:ext:${roomId}`,
  roomWiped: (roomId: string) => `room:wiped:${roomId}`,
  inviteAt: (userId: string) => `invite:at:${userId}`,
  cooldown: (a: string, b: string) => {
    const [x, y] = [a, b].sort();
    return `cooldown:${x}:${y}`;
  },
  userSocket: (userId: string) => `socket:${userId}`,
  queueWait: (userId: string) => `queue:wait:${userId}`,
};
