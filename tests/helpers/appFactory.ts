import express, { type Express } from 'express';
import authRoutes from '../../server/routes/auth.js';
import matchRoutes from '../../server/routes/match.js';
import coinRoutes from '../../server/routes/coins.js';
import chatRoutes from '../../server/routes/chat.js';
import adminRoutes from '../../server/routes/admin.js';
import healthRoutes from '../../server/routes/health.js';
import legalRoutes from '../../server/routes/legal.js';
import appConfigRoutes from '../../server/routes/appConfig.js';
import { setUseMemoryStoreForTests } from '../../server/store/memory.js';
import { markServerReady } from '../../server/logging/startup.js';
import { globalErrorHandler, jsonSyntaxErrorHandler } from '../../server/middleware/errors.js';
import { requestApp, type HttpResponse } from './http.js';

/** Valid password for TalkieNest policy (8–12 alphanumeric with letters + digits). */
export const TEST_PASSWORD = 'Pass1234';

export function createAppChecker(): Express {
  setUseMemoryStoreForTests(true);
  markServerReady();

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(jsonSyntaxErrorHandler);
  app.use(healthRoutes);
  app.use(legalRoutes);
  app.use('/api/app', appConfigRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/match', matchRoutes);
  app.use('/api/coins', coinRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res, next) => {
    if (_req.path === '/' || _req.path === '') return next();
    res.status(404).json({ error: 'Not found' });
  });
  app.use(globalErrorHandler);
  return app;
}

export async function api<T = unknown>(
  app: Express,
  method: string,
  path: string,
  options?: {
    token?: string;
    adminKey?: string;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
  },
): Promise<HttpResponse<T>> {
  const headers: Record<string, string> = { ...(options?.headers ?? {}) };
  if (options?.token) headers.Authorization = `Bearer ${options.token}`;
  if (options?.adminKey) headers['X-Admin-Key'] = options.adminKey;
  return requestApp<T>(app, method, path, {
    headers,
    body: options?.body,
    rawBody: options?.rawBody,
  });
}

export async function registerUser(
  app: Express,
  name: string,
  extra?: { password?: string; customUserId?: string; age?: number },
): Promise<{ token: string; user: { id: string; userId: string; displayName: string } }> {
  const password = extra?.password ?? TEST_PASSWORD;
  const res = await api<{
    token: string;
    user: { id: string; userId: string; displayName: string };
  }>(app, 'POST', '/api/auth/register', {
    body: {
      fullName: name,
      age: extra?.age ?? 25,
      gender: 'Male',
      interests: ['Music', 'Travel'],
      password,
      customUserId: extra?.customUserId,
    },
  });
  if (res.status !== 200 || !res.body.token) {
    throw new Error(`register failed (${res.status}): ${JSON.stringify(res.body)}`);
  }
  return { token: res.body.token, user: res.body.user };
}

export const TINY_JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA8A/9k=';
