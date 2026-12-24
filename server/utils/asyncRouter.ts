import { Router, type NextFunction, type Request, type Response } from 'express';

type Handler = (req: Request, res: Response, next: NextFunction) => unknown;

function passErrorsOn(handler: unknown): unknown {
  if (Array.isArray(handler)) return handler.map(passErrorsOn);
  // Paths, and error handlers with their four arguments, stay as they are.
  if (typeof handler !== 'function' || handler.length > 3) return handler;
  return (req: Request, res: Response, next: NextFunction) => {
    const result = (handler as Handler)(req, res, next);
    if (result instanceof Promise) result.catch(next);
  };
}

/**
 * Express 4 does not notice when an async handler fails, and then the request never gets an
 * answer. Handlers of this router hand every failure to the global error handler.
 */
export function asyncRouter(): Router {
  const router = Router();
  for (const method of ['use', 'get', 'post', 'put', 'patch', 'delete'] as const) {
    const register = (router[method] as (...args: unknown[]) => Router).bind(router);
    (router as unknown as Record<string, unknown>)[method] = (...args: unknown[]) => register(...args.map(passErrorsOn));
  }
  return router;
}
