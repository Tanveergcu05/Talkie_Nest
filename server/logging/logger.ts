import pino from 'pino';
import { env } from '../config/env.js';
import { PINO_REDACT_PATHS } from './sanitize.js';

export const logger = pino({
  level: env.logLevel,
  redact: {
    paths: [...PINO_REDACT_PATHS],
    censor: '[REDACTED]',
  },
  base: {
    service: 'talkienest',
    env: env.nodeEnv,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export type AppLogger = pino.Logger;
