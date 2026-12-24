/** Real PostgreSQL + Redis + routes + sockets, for end-to-end tests. */
import http from 'http';
import type { AddressInfo } from 'net';
import express from 'express';
import { Server } from 'socket.io';
import { io as connectClient, type Socket } from 'socket.io-client';

import adminRoutes from '../../server/routes/admin.js';
import { inviteApiRoutes, invitePageRoutes } from '../../server/routes/invites.js';
import authRoutes from '../../server/routes/auth.js';
import chatRoutes from '../../server/routes/chat.js';
import coinRoutes from '../../server/routes/coins.js';
import mediaRoutes from '../../server/routes/media.js';
import matchRoutes from '../../server/routes/match.js';
import { resetDatabaseForTests, runMigrations } from '../../server/db/migrate.js';
import { pool } from '../../server/db/pool.js';
import { connectRedis, getRedis } from '../../server/redis/client.js';
import { registerUser } from '../../server/services/authService.js';
import { joinQueue } from '../../server/services/matchService.js';
import { registerIo } from '../../server/sockets/io.js';
import { globalErrorHandler } from '../../server/middleware/errors.js';
import { setupSockets } from '../../server/sockets/index.js';
import { setUseMemoryStoreForTests } from '../../server/store/memory.js';
import { lockTestDatabase, preparePostgres } from './postgres.js';

export const PASSWORD = 'Str0ng!Passw0rd#9';

async function prepareRedis(): Promise<boolean> {
  try {
    await connectRedis();
    return true;
  } catch (err) {
    if (process.env.CI) throw err;
    return false;
  }
}

/** Await at the top level of a test file, for describe.skipIf(). */
export async function prepareServices(): Promise<boolean> {
  return await preparePostgres() && await prepareRedis();
}

export const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(mediaRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/match', matchRoutes);
app.use('/api/coins', coinRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/invites', inviteApiRoutes);
app.use(invitePageRoutes);
app.use(globalErrorHandler);

let server: http.Server;
let unlock: (() => Promise<void>) | null = null;
let counter = 0;
const clients: Socket[] = [];
export let io: Server;

async function openIo(): Promise<void> {
  server = http.createServer(app);
  io = new Server(server);
  registerIo(io);
  setupSockets(io, server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
}

export async function startStack(): Promise<void> {
  unlock = await lockTestDatabase();
  await resetDatabaseForTests(pool);
  await runMigrations(pool);
  setUseMemoryStoreForTests(false);
  await openIo();
}

/** Same database and Redis, new server process as far as clients can tell. */
export async function restartServer(): Promise<void> {
  closeClients();
  await io.close();
  await openIo();
}

function closeClients(): void {
  clients.splice(0).forEach((c) => c.close());
}

export async function resetClients(): Promise<void> {
  closeClients();
  await settle();
  await getRedis().flushdb();
}

export async function stopStack(): Promise<void> {
  closeClients();
  await settle();
  await io?.close();
  await getRedis().quit();
  await pool.end();
  await unlock?.();
}

export interface TestUser { id: string; talkieId: string; token: string }

export async function newUser(balance = 0): Promise<TestUser> {
  counter += 1;
  const letters = String(counter).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]);
  const { token, user } = await registerUser({
    fullName: `Tester ${letters}`, age: 25, gender: 'Male', interests: ['Music'], password: PASSWORD,
  });
  await pool.query('UPDATE users SET coins_balance = $2 WHERE id = $1', [user.id, balance]);
  return { id: user.id, talkieId: user.userId, token };
}

export const verifyPhone = (userId: string, phone: string) => pool.query(
  'UPDATE users SET verification_phone = $2, verification_phone_verified_at = NOW() WHERE id = $1',
  [userId, phone],
);

export type RecordedSocket = Socket & { seen: { event: string; data: any }[] };

export async function connect(user: TestUser): Promise<RecordedSocket> {
  const { port } = server.address() as AddressInfo;
  const socket = connectClient(`http://127.0.0.1:${port}`, {
    auth: { token: user.token }, transports: ['websocket'], reconnection: false, forceNew: true,
  }) as RecordedSocket;
  socket.seen = [];
  socket.onAny((event, data) => socket.seen.push({ event, data }));
  clients.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  return socket;
}

export async function waitFor(check: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 5000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

export const saw = (socket: RecordedSocket, event: string) => socket.seen.filter((e) => e.event === event);

export async function joinRoom(socket: RecordedSocket, roomId: string): Promise<void> {
  socket.emit('join_room', { roomId });
  await waitFor(
    () => [...io.sockets.adapter.rooms.get(roomId) ?? []].includes(socket.id!),
    'room join',
  );
}

/** Long enough for events already sent to be handled. */
export async function settle(): Promise<void> {
  await new Promise((r) => setTimeout(r, 250));
}

/** Two people meeting through the real matcher. */
export async function createChat(firstId: string, secondId: string): Promise<{ roomId: string; chatId: string }> {
  await joinQueue(firstId);
  const match = await joinQueue(secondId);
  if (!match) throw new Error('Expected a match');
  return match;
}

export const baseUrl = (): string => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
