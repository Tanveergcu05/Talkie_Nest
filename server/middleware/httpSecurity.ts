import type { Express } from 'express';
import helmet from 'helmet';
import { env } from '../config/env.js';

/** Helmet headers + hide Express. CSP/HSTS only in production so Vite HMR still works. */
export function applyHttpSecurity(app: Express): void {
  app.disable('x-powered-by');
  const isProd = env.nodeEnv === 'production';
  app.use(helmet({
    contentSecurityPolicy: isProd
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
            connectSrc: ["'self'", 'wss:', 'ws:', 'https:'],
            fontSrc: ["'self'", 'data:'],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    hsts: isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
  }));
}
