import { initSentry, captureException } from './server/logging/sentry.js';
import { logger } from './server/logging/logger.js';
import { sanitizeError } from './server/logging/sanitize.js';
import { startServer } from './server/index.js';

initSentry();

process.on('unhandledRejection', (reason) => {
  logger.error({ err: sanitizeError(reason) }, 'Unhandled promise rejection');
  captureException(reason);
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err: sanitizeError(err) }, 'Uncaught exception');
  captureException(err);
  process.exit(1);
});

startServer().catch((err) => {
  logger.fatal({ err: sanitizeError(err) }, 'Failed to start server');
  process.exit(1);
});
