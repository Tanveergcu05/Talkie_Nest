/**
 * Privacy, coin and security rules checked end to end:
 * real PostgreSQL, real Redis, the real routes and real socket connections.
 */
import http from 'http';
import type { AddressInfo } from 'net';
import { randomUUID } from 'crypto';
import express from 'express';
import { Server } from 'socket.io';
import { io as connectClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import adminRoutes from '../server/routes/admin.js';
import authRoutes from '../server/routes/auth.js';
import coinRoutes from '../server/routes/coins.js';
import matchRoutes from '../server/routes/match.js';
import { MIN_AGE } from '../server/constants/account.js';
import { AD_REWARD_COINS, WELCOME_COINS } from '../server/constants/coins.js';
import { COIN_PRODUCT_IDS, getCoinsForProduct } from '../server/constants/products.js';
import { resetDatabaseForTests, runMigrations } from '../server/db/migrate.js';
import { pool } from '../server/db/pool.js';
import { createFailureLimiter } from '../server/middleware/rateLimit.js';
import { connectRedis, getRedis } from '../server/redis/client.js';
import { registerUser, updateUserProfile } from '../server/services/authService.js';
import { saveMessage } from '../server/services/chatService.js';
import * as coins from '../server/services/coinService.js';
import { joinQueue, leaveQueue } from '../server/services/matchService.js';
import { registerIo } from '../server/sockets/io.js';
import { setupSockets } from '../server/sockets/index.js';
import { setUseMemoryStoreForTests } from '../server/store/memory.js';
import { requestApp } from './helpers/http.js';
import { lockTestDatabase, preparePostgres } from './helpers/postgres.js';

const PASSWORD = 'Str0ng!Passw0rd#9';

async function prepareRedis(): Promise<boolean> {
  try {
    await connectRedis();
    return true;
  } catch (err) {
    if (process.env.CI) throw err;
    return false;
  }
}

const servicesAvailable = await preparePostgres() && await prepareRedis();

const app = express();
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/match', matchRoutes);
app.use('/api/coins', coinRoutes);
app.use('/api/admin', adminRoutes);

let server: http.Server;
let io: Server;
let unlock: (() => Promise<void>) | null = null;
let counter = 0;
const clients: Socket[] = [];

interface TestUser { id: string; talkieId: string; token: string }

async function newUser(balance = 0): Promise<TestUser> {
  counter += 1;
  const letters = String(counter).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]);
  const { token, user } = await registerUser({
    fullName: `Tester ${letters}`, age: 25, gender: 'Male', interests: ['Music'], password: PASSWORD,
  });
  await pool.query('UPDATE users SET coins_balance = $2 WHERE id = $1', [user.id, balance]);
  return { id: user.id, talkieId: user.userId, token };
}

/** Sum of the ledger must always explain the balance change. */
async function ledgerSum(userId: string): Promise<number> {
  const r = await pool.query('SELECT COALESCE(SUM(amount), 0)::int AS n FROM coin_transactions WHERE user_id = $1', [userId]);
  return r.rows[0].n;
}

/** Two people meeting through the real matcher. */
async function createChat(firstId: string, secondId: string): Promise<{ roomId: string; chatId: string }> {
  await joinQueue(firstId, 'first');
  const match = await joinQueue(secondId, 'second');
  if (!match) throw new Error('Expected a match');
  return match;
}

const times = <T>(n: number, fn: () => Promise<T>) => Promise.all(Array.from({ length: n }, fn));

type RecordedSocket = Socket & { seen: { event: string; data: any }[] };

async function connect(user: TestUser): Promise<RecordedSocket> {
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

async function waitFor(check: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 5000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

const saw = (socket: RecordedSocket, event: string) => socket.seen.filter((e) => e.event === event);

async function joinRoom(socket: RecordedSocket, roomId: string): Promise<void> {
  socket.emit('join_room', { roomId });
  await waitFor(
    () => [...io.sockets.adapter.rooms.get(roomId) ?? []].includes(socket.id!),
    'room join',
  );
}

/** Events of one socket are handled in order, so a finished follow-up proves the earlier ones ran. */
async function settle(): Promise<void> {
  await new Promise((r) => setTimeout(r, 250));
}

describe.skipIf(!servicesAvailable)('phase 1: privacy, coins and security', () => {
  beforeAll(async () => {
    unlock = await lockTestDatabase();
    await resetDatabaseForTests(pool);
    await runMigrations(pool);
    setUseMemoryStoreForTests(false);
    server = http.createServer(app);
    io = new Server(server);
    registerIo(io);
    setupSockets(io);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  }, 60_000);

  beforeEach(async () => {
    clients.splice(0).forEach((c) => c.close());
    await settle();
    await getRedis().flushdb();
  });

  afterAll(async () => {
    clients.forEach((c) => c.close());
    await settle();
    await io?.close();
    await getRedis().quit();
    await pool.end();
    await unlock?.();
  });

  describe('matching', () => {
    it('pairs a crowd only into rooms they belong to, and leaves nobody waiting', async () => {
      const users = await Promise.all(Array.from({ length: 8 }, () => newUser()));
      for (let round = 0; round < 5; round += 1) {
        await getRedis().flushdb();
        const direct = await Promise.all(users.map((u) => joinQueue(u.id, `s-${u.id}`)));
        const results = await Promise.all(users.map(async (u, i) => direct[i] ?? joinQueue(u.id, `s-${u.id}`)));
        for (const [i, match] of results.entries()) {
          expect(match, `user ${i} in round ${round}`).not.toBeNull();
          const chat = await pool.query('SELECT user_a_id, user_b_id FROM chats WHERE room_id = $1', [match!.roomId]);
          const pair = [chat.rows[0].user_a_id, chat.rows[0].user_b_id];
          expect(pair).toContain(users[i].id);
          expect(pair).toContain(match!.peer.id);
          expect(match!.peer.id).not.toBe(users[i].id);
        }
        expect(new Set(results.map((r) => r!.roomId)).size).toBe(4);
      }
    });

    it('does not match blocked users, who still match other people', async () => {
      const [a, blocked, c] = [await newUser(), await newUser(), await newUser()];
      await pool.query('INSERT INTO blocked_users (user_id, blocked_user_id) VALUES ($1, $2)', [blocked.id, a.id]);
      expect(await joinQueue(blocked.id, 's1')).toBeNull();
      expect(await joinQueue(a.id, 's2')).toBeNull();
      const match = await joinQueue(c.id, 's3');
      expect(match?.peer.id).toBe(blocked.id); // longest waiting first
      expect(await joinQueue(a.id, 's2')).toBeNull();
    });

    it('never matches someone who left the queue', async () => {
      const [a, b, c] = [await newUser(), await newUser(), await newUser()];
      await joinQueue(a.id, 's1');
      await leaveQueue(a.id);
      expect(await joinQueue(b.id, 's2')).toBeNull();
      expect((await joinQueue(c.id, 's3'))?.peer.id).toBe(b.id);
    });
  });

  describe('messages', () => {
    async function chatWithOutsider() {
      const [sender, receiver, outsider] = [await newUser(), await newUser(), await newUser()];
      const { roomId, chatId } = await createChat(sender.id, receiver.id);
      const [s, r, x] = [await connect(sender), await connect(receiver), await connect(outsider)];
      await joinRoom(s, roomId);
      await joinRoom(r, roomId);
      return { sender, receiver, outsider, roomId, chatId, s, r, x };
    }
    const row = async (id: string) => (
      await pool.query('SELECT body, is_deleted, deleted_for, read_at FROM messages WHERE id = $1', [id])
    ).rows[0];

    it('lets only the sender delete for everyone', async () => {
      const { sender, roomId, chatId, s, r, x } = await chatWithOutsider();
      const { id } = await saveMessage(chatId, sender.id, 'hello private');

      x.emit('delete_message', { messageId: id, scope: 'everyone', roomId });
      r.emit('delete_message', { messageId: id, scope: 'everyone', roomId });
      x.emit('delete_message', { messageId: id, scope: 'me', roomId });
      await settle();
      expect(await row(id)).toMatchObject({ body: 'hello private', is_deleted: false, deleted_for: null });
      expect([...saw(s, 'message_deleted'), ...saw(r, 'message_deleted')]).toEqual([]);

      s.emit('delete_message', { messageId: id, scope: 'everyone' });
      await waitFor(() => saw(r, 'message_deleted').length > 0, 'receiver to see the deletion');
      expect(await row(id)).toMatchObject({ is_deleted: true, deleted_for: 'everyone' });
    });

    it('ignores typing from outside the chat, and survives broken events', async () => {
      const { roomId, s, r, x } = await chatWithOutsider();
      x.emit('typing', { roomId, active: true });
      x.emit('typing');
      x.emit('delete_message');
      x.emit('delete_message', { messageId: 'local-1', scope: 'everyone' });
      x.emit('view_once_opened', { messageId: null });
      await settle();
      expect([...saw(s, 'typing'), ...saw(r, 'typing')]).toEqual([]);
      s.emit('typing', { roomId, active: true });
      await waitFor(() => saw(r, 'typing').length > 0, 'typing from the real partner');
    });

    it('burns a view-once photo only when the receiver opens it', async () => {
      const { sender, chatId, s, r, x } = await chatWithOutsider();
      const photo = await saveMessage(chatId, sender.id, 'photo-data', 'image', true);
      const normal = await saveMessage(chatId, sender.id, 'normal text');
      x.emit('view_once_opened', { messageId: photo.id });
      s.emit('view_once_opened', { messageId: photo.id });
      r.emit('view_once_opened', { messageId: normal.id });
      await settle();
      expect((await row(photo.id)).body).toBe('photo-data');
      expect((await row(normal.id)).body).toBe('normal text');
      r.emit('view_once_opened', { messageId: photo.id });
      await waitFor(() => saw(s, 'view_once_opened').length > 0, 'sender to be told');
      expect((await row(photo.id)).body).toBe('VIEW ONCE');
    });

    it('marks messages seen only inside the named chat', async () => {
      const { sender, chatId, outsider, x, r, roomId } = await chatWithOutsider();
      const { id } = await saveMessage(chatId, sender.id, 'unread');
      const other = await createChat(outsider.id, (await newUser()).id);
      x.emit('messages_seen', { roomId: other.roomId, messageIds: [id] });
      await settle();
      expect((await row(id)).read_at).toBeNull();
      r.emit('messages_seen', { roomId, messageIds: [id, 'local-2'] });
      await settle();
      expect((await row(id)).read_at).not.toBeNull();
    });
  });

  describe('coins', () => {
    it('pays each reward once when requests arrive together', async () => {
      const u = await newUser();
      await coins.unlockWelcomeBonus(u.id);
      const welcome = await times(10, () => coins.claimWelcomeBonus(u.id));
      expect(welcome.filter((r) => r.ok)).toHaveLength(1);
      expect(await coins.getBalance(u.id)).toBe(WELCOME_COINS);

      const ads = await times(10, () => coins.claimAdReward(u.id));
      expect(ads.filter((r) => r.ok)).toHaveLength(1);
      expect(await coins.getBalance(u.id)).toBe(WELCOME_COINS + AD_REWARD_COINS);

      const daily = await times(10, () => coins.claimDailyReward(u.id));
      const paid = daily.filter((r) => r.ok);
      expect(paid).toHaveLength(1);
      expect(await coins.getBalance(u.id)).toBe(WELCOME_COINS + AD_REWARD_COINS + paid[0].reward);
      expect(await ledgerSum(u.id)).toBe(await coins.getBalance(u.id));
    });

    it('never spends or gifts more than the balance', async () => {
      const [a, b] = [await newUser(100), await newUser()];
      const gifts = await times(10, () => coins.transferGift(a.id, b.id, 100));
      expect(gifts.filter((g) => g.ok)).toHaveLength(1);
      expect([await coins.getBalance(a.id), await coins.getBalance(b.id)]).toEqual([0, 100]);

      const spends = await times(10, () => coins.deductCoins(b.id, 30));
      expect(spends.filter((s) => s.ok)).toHaveLength(3);
      expect(await coins.getBalance(b.id)).toBe(10);
      expect(await ledgerSum(b.id)).toBe(10);
    });

    it('does not deadlock or lose coins when two people gift each other', async () => {
      const [a, b] = [await newUser(1000), await newUser(1000)];
      await Promise.all(Array.from({ length: 20 }, (_, i) => (
        i % 2 ? coins.transferGift(a.id, b.id, 50) : coins.transferGift(b.id, a.id, 50)
      )));
      expect(await coins.getBalance(a.id) + await coins.getBalance(b.id)).toBe(2000);
    });

    it('rejects self, negative and fractional gifts', async () => {
      const [a, b] = [await newUser(500), await newUser()];
      for (const [to, amount] of [[a.id, 100], [b.id, -100], [b.id, 50.5], [b.id, NaN]] as const) {
        expect((await coins.transferGift(a.id, to, amount)).ok).toBe(false);
      }
      expect(await coins.getBalance(a.id)).toBe(500);
    });

    it('credits one purchase once', async () => {
      const u = await newUser();
      const productId = COIN_PRODUCT_IDS[0];
      const purchase = { userId: u.id, productId, purchaseToken: `dev_sim_${randomUUID()}`, platform: 'android' as const };
      const results = await times(6, () => coins.verifyAndCreditPurchase(purchase));
      expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
      expect(await coins.getBalance(u.id)).toBe(getCoinsForProduct(productId));
    });

    it('has a database rule against negative balances', async () => {
      const u = await newUser();
      await expect(pool.query('UPDATE users SET coins_balance = -1 WHERE id = $1', [u.id])).rejects.toThrow(/non_negative/);
    });
  });

  describe('accounts', () => {
    const register = (age: unknown) => requestApp<{ error?: string }>(app, 'POST', '/api/auth/register', {
      body: { fullName: 'Age Tester', gender: 'Male', password: PASSWORD, age },
    });

    it('refuses anyone under 18, or with no age', async () => {
      for (const age of [5, MIN_AGE - 1, undefined, null, 'abc', 17.9, 500]) {
        const res = await register(age);
        expect(res.status, `age ${age}`).toBe(400);
        expect(res.body.error).toMatch(/age/i);
      }
      expect((await register(MIN_AGE)).status).toBe(200);
      const u = await newUser();
      await expect(updateUserProfile(u.id, { age: 17 })).rejects.toThrow(/age/i);
    });

    it('gives the same answer for an unknown account and a wrong password', async () => {
      const u = await newUser();
      const login = (displayName: string) => requestApp(app, 'POST', '/api/auth/login', { body: { displayName, password: 'wrongPass1' } });
      const [known, unknown] = [await login(u.talkieId), await login('zzz-nobody')];
      expect(known.status).toBe(401);
      expect(unknown).toMatchObject({ status: 401, body: known.body });
    });

    it('no longer gives user details for free', async () => {
      const [a, b] = [await newUser(), await newUser()];
      const headers = { Authorization: `Bearer ${a.token}` };
      const lookup = await requestApp(app, 'GET', `/api/match/lookup/${b.talkieId}`, { headers });
      expect(lookup.status).toBe(410);
      expect(JSON.stringify(lookup.body)).not.toContain(b.id);
      const preview = await requestApp(app, 'GET', '/api/match/online-preview', { headers });
      expect(preview.body).toEqual({ users: [], count: 0 });
    });
  });
});

describe('failed attempt limiter', () => {
  it('blocks after too many failures and does not count successes', async () => {
    const limited = express();
    limited.get('/', createFailureLimiter(3, (s) => s === 401, () => 'one-client', () => false), (req, res) => {
      res.sendStatus(req.headers['x-key'] === 'right' ? 200 : 401);
    });
    const hit = async (key: string) => (await requestApp(limited, 'GET', '/', { headers: { 'x-key': key } })).status;
    for (let i = 0; i < 6; i += 1) expect(await hit('right')).toBe(200);
    for (let i = 0; i < 3; i += 1) expect(await hit('wrong')).toBe(401);
    expect(await hit('wrong')).toBe(429);
    expect(await hit('right')).toBe(429);
  });
});
