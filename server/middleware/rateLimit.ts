import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function createLimiter(windowMs: number, max: number) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
    skip: () => env.nodeEnv === 'test',
  });
}

export const authRateLimiter = createLimiter(60 * 1000, 60);
export const coinsRateLimiter = createLimiter(60 * 1000, 40);
export const reportRateLimiter = createLimiter(60 * 1000, 10);
export const verificationRateLimiter = createLimiter(60 * 1000, 5);
export const adminRateLimiter = createLimiter(60 * 1000, 120);
export const chatRespondRateLimiter = createLimiter(60 * 1000, 20);
