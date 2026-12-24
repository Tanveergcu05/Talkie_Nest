import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { checkSession, getRestrictionMessage } from '../services/accountService.js';

export interface AuthUser {
  id: string;
  userId: string;
  displayName: string;
  /** Token version: must equal the account's, which a password change raises. */
  tv?: number;
}

export const SESSION_ENDED_MESSAGE = 'Your session has ended. Please sign in again.';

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

export function tokenFor(user: {
  id: string; user_id: string; display_name: string; token_version?: number;
}): string {
  return signToken({
    id: user.id, userId: user.user_id, displayName: user.display_name, tv: user.token_version ?? 0,
  });
}

export function verifyToken(token: string): AuthUser | null {
  try {
    return jwt.verify(token, env.jwtSecret) as AuthUser;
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
  const session = await checkSession(user);
  if (session === 'ended') {
    res.status(401).json({ error: SESSION_ENDED_MESSAGE });
    return;
  }
  if (session === 'restricted') {
    res.status(403).json({ error: await getRestrictionMessage(user.id), restricted: true });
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
