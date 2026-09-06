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
        url: r.url,
        userId: r.user?.id,
      };
    },
    res: (res) => ({
      statusCode: res.statusCode,
    }),
  },
  autoLogging: {
    ignore: (req) => {
      const url = req.url ?? '';
      return url === '/live' || url === '/ready' || url === '/health' || url === '/api/health';
    },
  },
});
