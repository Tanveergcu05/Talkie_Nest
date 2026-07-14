import * as Sentry from '@sentry/node';
import { env } from '../config/env.js';
import { sanitizeForLog } from './sanitize.js';
import { logger } from './logger.js';

let enabled = false;

export function initSentry(): void {
  if (!env.sentryDsn) {
    logger.info('Sentry disabled (SENTRY_DSN not set)');
    return;
  }

  Sentry.init({
    dsn: env.sentryDsn,
    environment: env.nodeEnv,
    release: env.sentryRelease || undefined,
    tracesSampleRate: env.sentryTracesSampleRate,
    beforeSend(event) {
      if (event.request?.headers) {
        event.request.headers = sanitizeForLog(event.request.headers) as Record<string, string>;
      }
      if (event.request?.data) {
        event.request.data = sanitizeForLog(event.request.data);
      }
      if (event.extra) {
        event.extra = sanitizeForLog(event.extra);
      }
      return event;
    },
  });

  enabled = true;
  logger.info({ tracesSampleRate: env.sentryTracesSampleRate }, 'Sentry initialized');
}

export function isSentryEnabled(): boolean {
  return enabled;
}

export function captureException(
  err: unknown,
  context?: Record<string, unknown>,
): void {
  if (!enabled) return;
  Sentry.withScope((scope) => {
    if (context) {
      const safe = sanitizeForLog(context);
      for (const [key, value] of Object.entries(safe)) {
        scope.setExtra(key, value);
      }
    }
    Sentry.captureException(err);
  });
}
