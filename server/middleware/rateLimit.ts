import rateLimit, { type Store } from 'express-rate-limit';
import { env } from '../config/env.js';
import { getRedis } from '../redis/client.js';
import { useMemoryStore } from '../store/memory.js';

function createRedisStore(prefix: string, windowMs: number): Store {
  return {
    async increment(key: string) {
      try {
        const redis = getRedis();
        const redisKey = `rl:${prefix}:${key}`;
        const totalHits = await redis.incr(redisKey);
        if (totalHits === 1) await redis.pexpire(redisKey, windowMs);
        const pttl = await redis.pttl(redisKey);
        return {
          totalHits,
          resetTime: new Date(Date.now() + Math.max(pttl, 0)),
        };
      } catch {
        return { totalHits: 1, resetTime: new Date(Date.now() + windowMs) };
      }
    },
    async decrement(key: string) {
      try {
        await getRedis().decr(`rl:${prefix}:${key}`);
      } catch {
        /* ignore */
      }
    },
    async resetKey(key: string) {
      try {
        await getRedis().del(`rl:${prefix}:${key}`);
      } catch {
        /* ignore */
      }
    },
  };
}

function createLimiter(windowMs: number, max: number, prefix: string) {
  const useRedis = env.nodeEnv !== 'test' && !useMemoryStore;
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
    skip: () => env.nodeEnv === 'test',
    ...(useRedis ? { store: createRedisStore(prefix, windowMs) } : {}),
  });
}

export const authRateLimiter = createLimiter(60 * 1000, 60, 'auth');
export const coinsRateLimiter = createLimiter(60 * 1000, 40, 'coins');
export const reportRateLimiter = createLimiter(60 * 1000, 10, 'report');
export const verificationRateLimiter = createLimiter(60 * 1000, 5, 'verify');
export const adminRateLimiter = createLimiter(60 * 1000, 30, 'admin');
export const chatRespondRateLimiter = createLimiter(60 * 1000, 20, 'chat');
