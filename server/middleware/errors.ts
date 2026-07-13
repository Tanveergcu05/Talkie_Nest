import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';

export function safeErrorMessage(err: unknown, fallback = 'Request failed'): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function isLikelyClientError(message: string): boolean {
  return /required|invalid|must be|too large|already|not found|password|talkie id|phone|upload|amount|characters|restricted/i.test(message);
}

export function sendRouteError(
  res: Response,
  err: unknown,
  fallback: string,
  serverStatus = 500,
): void {
  const message = safeErrorMessage(err, fallback);
  const status = isLikelyClientError(message) ? 400 : serverStatus;
  if (status >= 500) console.error(fallback, err);
  res.status(status).json({ error: message });
}

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  console.error('Unhandled error:', err);
  const message = env.nodeEnv === 'production'
    ? 'Internal server error'
    : safeErrorMessage(err, 'Internal server error');
  res.status(500).json({ error: message });
}
