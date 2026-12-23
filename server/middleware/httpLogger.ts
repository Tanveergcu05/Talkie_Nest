import pinoHttp from 'pino-http';
import { Request } from 'express';
import { logger } from '../logging/logger.js';

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req) => (req as Request).id,
  customProps: (req) => ({
    userId: (req as Request).user?.id ?? undefined,
  }),
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  serializers: {
    req: (req) => {
      const r = req as Request;
      return {
        id: r.id,
        method: r.method,
        // Whoever knows a file's name can open it, so names stay out of the logs.
        url: r.url.replace(/^\/media\/.*/, '/media/[file]'),
        userId: r.user?.id,
      };
    },
    res: (res) => ({
      statusCode: res.statusCode,
    }),
  },
  autoLogging: {
    ignore: (req) => req.url === '/live' || req.url === '/ready' || req.url === '/health',
  },
});
