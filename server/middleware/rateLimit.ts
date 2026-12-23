import type { Request } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { talkieIdLookupKeys } from '../utils/ids.js';
import { normalizePhone } from '../utils/phone.js';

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
export const mediaRateLimiter = createLimiter(60 * 1000, 20);
export const reportRateLimiter = createLimiter(60 * 1000, 10);
export const verificationRateLimiter = createLimiter(60 * 1000, 5);
export const passwordRateLimiter = createLimiter(60 * 1000, 10);
export const adminRateLimiter = createLimiter(60 * 1000, 120);
export const chatRespondRateLimiter = createLimiter(60 * 1000, 20);

/** Counts only responses that match isFailure, so normal use is never slowed down. */
export function createFailureLimiter(
  max: number,
  isFailure: (statusCode: number) => boolean,
  keyFor: (req: Request) => string = (req) => req.ip ?? 'unknown',
  skip = () => env.nodeEnv === 'test',
) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many failed attempts. Please try again in 15 minutes.' },
    keyGenerator: keyFor,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_req, res) => !isFailure(res.statusCode),
    skip,
  });
}

/** 10 wrong admin keys per address in 15 minutes. */
export const failedAdminKeyLimiter = createFailureLimiter(10, (s) => s === 401);

/** "TN-00042" and "TN-00042-M" open the same account, so they share one count. */
export function loginFailureKey(req: Pick<Request, 'ip' | 'body'>): string {
  const typed = String(req.body?.identifier ?? req.body?.displayName ?? '').trim().slice(0, 100);
  const phone = normalizePhone(typed);
  if (/^\+\d{10,15}$/.test(phone)) return `${req.ip}:${phone}`;
  const shortest = talkieIdLookupKeys(typed).sort((a, b) => a.length - b.length)[0];
  return `${req.ip}:${(shortest ?? typed).toLowerCase()}`;
}

/** 10 wrong passwords per account and address in 15 minutes. */
export const failedLoginLimiter = createFailureLimiter(
  10,
  (s) => s === 401,
  loginFailureKey,
);
