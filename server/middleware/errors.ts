import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';
import { sanitizeError } from '../logging/sanitize.js';
import { captureException } from '../logging/sentry.js';

/** PostgreSQL's own errors carry a five-character code. Their text names tables and columns. */
function databaseErrorCode(err: unknown): string | null {
  const { code, severity } = (err ?? {}) as { code?: unknown; severity?: unknown };
  return severity && typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : null;
}

/** Class 22: the request carried a value of the wrong form, such as an id that is not one. */
function statusOf(err: unknown): number | undefined {
  if (databaseErrorCode(err)?.startsWith('22')) return 400;
  const { status, statusCode } = (err ?? {}) as { status?: number; statusCode?: number };
  return status ?? statusCode;
}

export function safeErrorMessage(err: unknown, fallback = 'Request failed'): string {
  if (databaseErrorCode(err)) return fallback;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function isLikelyClientError(message: string): boolean {
  return /required|invalid|must be|too large|already|not found|password|talkie id|phone|upload|amount|characters|restricted/i.test(message);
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
  const isClientError = databaseErrorCode(err) ? statusOf(err) === 400 : isLikelyClientError(message);
  const status = isClientError ? 400 : serverStatus;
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

export function globalErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const log = routeLog(req);
  const status = statusOf(err) ?? 500;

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
    : safeErrorMessage(err, status < 500 ? 'Invalid request' : 'Internal server error');

  if (!res.headersSent) {
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
}
