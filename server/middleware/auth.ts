import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { ACCOUNT_RESTRICTED_MESSAGE, isUserFlagged } from '../services/accountService.js';

export interface AuthUser {
  id: string;
  userId: string;
  displayName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(payload: AuthUser): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as jwt.SignOptions);
}

export function verifyToken(token: string): AuthUser | null {
  try {
    return jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }) as AuthUser;
  } catch {
    return null;
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const user = verifyToken(header.slice(7));
  if (!user) {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }
  if (await isUserFlagged(user.id)) {
    res.status(403).json({ error: ACCOUNT_RESTRICTED_MESSAGE, restricted: true });
    return;
  }
  req.user = user;
  if (req.log) {
    req.log = req.log.child({ userId: user.id });
  }
  next();
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    req.user = verifyToken(header.slice(7)) ?? undefined;
  }
  next();
}
