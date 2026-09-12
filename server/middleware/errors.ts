import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';
import { sanitizeError } from '../logging/sanitize.js';
import { captureException } from '../logging/sentry.js';

export function safeErrorMessage(err: unknown, fallback = 'Request failed'): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function isLikelyClientError(message: string): boolean {
  return /required|invalid|must be|too large|already|not found|password|talkie id|phone|upload|amount|characters|restricted|cannot/i.test(message);
}

function routeLog(req: Request | undefined) {
  return req?.log ?? logger;
}

export function sendRouteError(
  res: Response,
  err: unknown,
  fallback: string,
  serverStatus = 500,
  req?: Request,
): void {
  const message = safeErrorMessage(err, fallback);
  const status = isLikelyClientError(message) ? 400 : serverStatus;
  const log = routeLog(req);

  if (status >= 500) {
    log.error({
      err: sanitizeError(err),
      requestId: req?.id,
      userId: req?.user?.id,
      fallback,
      status,
    }, 'Route error');
    captureException(err, {
      requestId: req?.id,
      userId: req?.user?.id,
      fallback,
      status,
    });
  }

  res.status(status).json({ error: message });
}

/** Express 4 does not catch rejected async handlers — wrap so `next(err)` reaches globalErrorHandler. */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => unknown,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    void Promise.resolve(fn(req, res, next)).catch(next);
  };
}

let processSafetyInstalled = false;

/** Last-resort net: log rejected promises instead of letting Node terminate the process. */
export function installProcessSafetyNets(): void {
  if (processSafetyInstalled) return;
  processSafetyInstalled = true;
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: sanitizeError(reason) }, 'Unhandled promise rejection');
    captureException(reason);
  });
}

export function globalErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const log = routeLog(req);
  const status = (err as { status?: number }).status
    ?? (err as { statusCode?: number }).statusCode
    ?? 500;

  log.error({
    err: sanitizeError(err),
    requestId: req.id,
    userId: req.user?.id,
    method: req.method,
    path: req.path,
    status,
  }, 'Unhandled error');

  captureException(err, {
    requestId: req.id,
    userId: req.user?.id,
    method: req.method,
    path: req.path,
    status,
  });

  const message = env.nodeEnv === 'production' && status >= 500
    ? 'Internal server error'
    : safeErrorMessage(err, 'Internal server error');

  if (!res.headersSent) {
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
}
