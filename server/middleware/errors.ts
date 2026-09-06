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
  if (/sql|econnrefused|etimedout|authentication failed|postgres|redis|enoent|stack trace|upstream/i.test(message)) {
    return false;
  }
  return /required|invalid|must be|too large|already|not found|password|talkie id|phone|upload|amount|characters|restricted|fields to update|please wait|wrong code|6-digit|request a code|code expired|too many wrong|could not send sms/i.test(message);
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

  // Never send database / upstream internals to the client.
  const clientMessage = status >= 500 ? fallback : message;
  res.status(status).json({ error: clientMessage });
}

/** Body-parser SyntaxError → 400 JSON instead of an HTML 500. */
export function jsonSyntaxErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const e = err as { status?: number; type?: string; message?: string };
  const syntax = err instanceof SyntaxError && (
    e.type === 'entity.parse.failed'
    || (e.status === 400 && 'body' in (err as object))
    || (e.status === 400 && /json|unexpected token/i.test(e.message || ''))
  );
  if (syntax) {
    if (!res.headersSent) res.status(400).json({ error: 'Invalid JSON' });
    return;
  }
  next(err);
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
