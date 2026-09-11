import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { io as ioc, type Socket } from 'socket.io-client';
import { signToken } from '../../server/middleware/auth.js';
import { hashPassword } from '../../server/utils/password.js';
import { memoryStore, setUseMemoryStoreForTests } from '../../server/store/memory.js';
import { registerIo } from '../../server/sockets/io.js';
import { SOCKET_MAX_HTTP_BUFFER_SIZE } from '../../server/constants/chatLimits.js';
import { resetSocketRuntimeForTests, setupSockets } from '../../server/sockets/index.js';

export type SocketServerCtx = {
  io: Server;
  httpServer: HttpServer;
  url: string;
};

export function registerMemUser(name: string, gender = 'Male') {
  return memoryStore.register({
    fullName: name,
    age: 24,
    gender,
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

export function tokenFor(user: { id: string; user_id: string; display_name: string }) {
  return signToken({ id: user.id, userId: user.user_id, displayName: user.display_name });
}

export function onceEvent<T = unknown>(socket: Socket, event: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timed out waiting for "${event}"`));
    }, timeoutMs);
    function onEvent(data: T) {
      clearTimeout(timer);
      resolve(data);
    }
    socket.once(event, onEvent);
  });
}

/** Fail if `event` fires within `timeoutMs` — used to prove strangers cannot inject into a room. */
export function expectNoEvent(socket: Socket, event: string, timeoutMs = 400): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      resolve();
    }, timeoutMs);
    function onEvent(data: unknown) {
      clearTimeout(timer);
      socket.off(event, onEvent);
      reject(new Error(`Unexpected "${event}": ${JSON.stringify(data)}`));
    }
    socket.on(event, onEvent);
  });
}

export async function startSocketServer(): Promise<SocketServerCtx> {
  setUseMemoryStoreForTests(true);
  const httpServer = createServer();
  const io = new Server(httpServer, {
    cors: { origin: '*' },
    transports: ['websocket', 'polling'],
    maxHttpBufferSize: SOCKET_MAX_HTTP_BUFFER_SIZE,
  });
  registerIo(io);
  setupSockets(io);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = httpServer.address() as AddressInfo;
  return { io, httpServer, url: `http://127.0.0.1:${addr.port}` };
}

export async function connectAuthed(url: string, token: string): Promise<Socket> {
  const socket = ioc(url, {
    auth: { token },
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Socket connect timed out')), 5000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
  return socket;
}

export async function closeSocketServer(ctx: SocketServerCtx, sockets: Socket[] = []): Promise<void> {
  resetSocketRuntimeForTests();
  for (const s of sockets) {
    s.removeAllListeners();
    s.disconnect();
  }
  ctx.io.disconnectSockets(true);
  await new Promise<void>((resolve) => {
    ctx.io.close(() => resolve());
  });
}
