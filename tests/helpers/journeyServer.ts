import http from 'http';
import express from 'express';
import { Server as SocketServer } from 'socket.io';
import { io as ioClient, type Socket } from 'socket.io-client';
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
import { setupSockets, stopAllRoomTimersForTests } from '../../server/sockets/index.js';
import { registerIo, unregisterIo } from '../../server/sockets/io.js';
import { TEST_PASSWORD } from './appFactory.js';

export interface JourneyServer {
  url: string;
  port: number;
  io: SocketServer;
  close: () => Promise<void>;
}

export async function startJourneyServer(): Promise<JourneyServer> {
  setUseMemoryStoreForTests(true);
  markServerReady();

  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(healthRoutes);
  app.use(legalRoutes);
  app.use('/api/app', appConfigRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/match', matchRoutes);
  app.use('/api/coins', coinRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/admin', adminRoutes);

  const httpServer = http.createServer(app);
  const io = new SocketServer(httpServer, {
    cors: { origin: '*' },
    transports: ['websocket', 'polling'],
  });
  registerIo(io);
  setupSockets(io);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = httpServer.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const url = `http://127.0.0.1:${port}`;

  return {
    url,
    port,
    io,
    close: async () => {
      stopAllRoomTimersForTests();
      unregisterIo();
      await new Promise<void>((resolve) => {
        io.close();
        httpServer.close(() => resolve());
      });
    },
  };
}

export async function jsonFetch<T = unknown>(
  baseUrl: string,
  method: string,
  path: string,
  options?: { token?: string; body?: unknown },
): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options?.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let body: T;
  try {
    body = JSON.parse(text) as T;
  } catch {
    body = text as T;
  }
  return { status: res.status, body };
}

export async function registerOnServer(
  url: string,
  name: string,
  extra?: { password?: string; customUserId?: string; age?: number; gender?: string },
) {
  const res = await jsonFetch<{
    token: string;
    user: {
      id: string;
      userId: string;
      displayName: string;
      coinsBalance: number;
      hasPurchasedCoins?: boolean;
    };
  }>(url, 'POST', '/api/auth/register', {
    body: {
      fullName: name,
      age: extra?.age ?? 25,
      gender: extra?.gender ?? 'Male',
      interests: ['Music', 'Travel'],
      password: extra?.password ?? TEST_PASSWORD,
      customUserId: extra?.customUserId,
    },
  });
  if (res.status !== 200 || !res.body.token) {
    throw new Error(`register failed (${res.status}): ${JSON.stringify(res.body)}`);
  }
  return { token: res.body.token, user: res.body.user };
}

export function connectAuthedSocket(url: string, token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(url, {
      transports: ['websocket'],
      auth: { token },
      reconnection: false,
      timeout: 4000,
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('socket connect timeout'));
    }, 5000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      socket.close();
      reject(err);
    });
  });
}

export function waitForEvent<T>(socket: Socket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`timed out waiting for ${event}`));
    }, timeoutMs);
    function onEvent(data: T) {
      clearTimeout(timer);
      resolve(data);
    }
    socket.once(event, onEvent);
  });
}

export async function collectEvents<T>(
  socket: Socket,
  event: string,
  count: number,
  timeoutMs = 5000,
): Promise<T[]> {
  const got: T[] = [];
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`timed out collecting ${event} (got ${got.length}/${count})`));
    }, timeoutMs);
    function onEvent(data: T) {
      got.push(data);
      if (got.length >= count) {
        clearTimeout(timer);
        socket.off(event, onEvent);
        resolve(got);
      }
    }
    socket.on(event, onEvent);
  });
}
