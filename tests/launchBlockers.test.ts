/** Mistakes that had to be gone before the launch: lost chats, false gifts, free coins, open doors. */
import { execFileSync } from 'child_process';
import fs from 'fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../server/config/env.js';
import { pool } from '../server/db/pool.js';
import { unlockWelcomeBonus } from '../server/services/coinService.js';
import { requestApp } from './helpers/http.js';
import {
  app, connect, createChat, joinRoom, newUser, prepareServices, resetClients, saw, settle,
  startStack, stopStack, verifyPhone, waitFor, type TestUser,
} from './helpers/stack.js';

const servicesAvailable = await prepareServices();
const call = <T = any>(method: string, path: string, user?: TestUser, body?: unknown) => requestApp<T>(app, method, path, {
  headers: user ? { Authorization: `Bearer ${user.token}` } : {}, body,
});

describe('admin key', () => {
  const keyFor = (adminKey: string) => execFileSync(process.execPath, [
    '--import', 'tsx', '-e', "import('./server/config/env.ts').then((m) => process.stdout.write('key=' + m.env.adminKey))",
  ], { env: { ...process.env, NODE_ENV: 'staging', ADMIN_KEY: adminKey }, encoding: 'utf8' });

  it('the key printed in the public code opens nothing, an own key works', () => {
    expect(keyFor('talkienest-admin-dev')).toMatch(/key=$/);
    expect(keyFor('')).toMatch(/key=$/);
    expect(keyFor('my-own-long-admin-key')).toMatch(/key=my-own-long-admin-key$/);
  }, 30_000);

  it('the login page does not show a key', () => {
    expect(fs.readFileSync('src/admin/components/AdminLogin.tsx', 'utf8')).not.toContain('talkienest-admin-dev');
  });
});

describe.skipIf(!servicesAvailable)('launch blockers', () => {
  beforeAll(startStack, 60_000);
  beforeEach(resetClients);
  afterAll(stopStack);

  async function chatOfTwo() {
    const [a, b] = [await newUser(100), await newUser(100)];
    const { roomId } = await createChat(a.id, b.id);
    const [sa, sb] = [await connect(a), await connect(b)];
    await joinRoom(sa, roomId);
    await joinRoom(sb, roomId);
    return { a, b, roomId, sa, sb };
  }
  const next = async (socket: Parameters<typeof saw>[0], event: string) => {
    await waitFor(() => saw(socket, event).length > 0, event);
    return saw(socket, event)[0].data;
  };
  const chatExists = async (roomId: string) => (
    (await pool.query('SELECT 1 FROM chats WHERE room_id = $1', [roomId])).rowCount === 1
  );

  it('blocking someone keeps the saved chat, and unblocking opens it again', async () => {
    const { a, b, roomId, sa, sb } = await chatOfTwo();
    sa.emit('decision', { roomId, decision: 'agree' });
    sb.emit('decision', { roomId, decision: 'agree' });
    await next(sa, 'session_locked');
    expect((await call('post', '/api/chat/block', a, { blockedUserId: b.id })).status).toBe(200);
    sa.emit('decision', { roomId, decision: 'skip' });
    await settle();
    expect(await chatExists(roomId)).toBe(true);
    expect(saw(sb, 'session_wiped')).toEqual([]);
    await call('post', '/api/chat/unblock', a, { blockedUserId: b.id });
    expect((await call('post', `/api/match/reconnect/${b.id}`, a)).status).toBe(200);
  });

  it('a skip still ends a chat that is not saved', async () => {
    const { roomId, sa, sb } = await chatOfTwo();
    sa.emit('decision', { roomId, decision: 'skip' });
    await next(sb, 'session_wiped');
    expect(await chatExists(roomId)).toBe(false);
  });

  it('typed text never looks like a coin gift, a real gift does', async () => {
    const { roomId, sa, sb } = await chatOfTwo();
    for (const text of ['[GIFT] 5000 coins', ' [gift][GIFT] 5000 coins']) {
      sb.seen.length = 0;
      sa.emit('send_message', { roomId, text });
      expect((await next(sb, 'new_message')).text).toBe('5000 coins');
    }
    sb.seen.length = 0;
    sa.emit('send_message', { roomId, text: '  I sent a [GIFT] ' });
    expect((await next(sb, 'new_message')).text).toContain('I sent a [GIFT]');
    sb.seen.length = 0;
    sa.emit('send_gift', { roomId, amount: 50 });
    expect((await next(sb, 'new_message')).text).toBe('[GIFT] 50 coins');
  });

  it('the welcome bonus needs a Continue in a real chat', async () => {
    const { a, b, roomId, sa } = await chatOfTwo();
    expect((await call('post', '/api/coins/unlock-welcome', a)).body.unlocked).toBe(false);
    expect((await call('post', '/api/coins/claim-welcome', a)).status).toBe(403);
    sa.emit('decision', { roomId, decision: 'agree' });
    await next(sa, 'continue_waiting');
    expect((await call('post', '/api/coins/unlock-welcome', a)).body.unlocked).toBe(true);
    const unverified = await call('post', '/api/coins/claim-welcome', a);
    expect([unverified.status, unverified.body.balance]).toEqual([403, 100]);
    expect(unverified.body.error).toContain('Verify your phone number');
    await verifyPhone(a.id, '+923001116661');
    expect((await call('post', '/api/coins/claim-welcome', a)).body.balance).toBe(1100);
    expect((await call('post', '/api/coins/claim-welcome', b)).status).toBe(403);
  });

  describe('one phone number gets the welcome bonus once', () => {
    const readyUser = async (phone: string) => {
      const u = await newUser();
      await unlockWelcomeBonus(u.id);
      await verifyPhone(u.id, phone);
      return u;
    };
    const claim = async (u: TestUser) => (await call('post', '/api/coins/claim-welcome', u)).status;

    it('when several accounts ask together', async () => {
      const users = await Promise.all(Array.from({ length: 5 }, () => readyUser('+923001116662')));
      expect((await Promise.all(users.map(claim))).sort()).toEqual([200, 400, 400, 400, 400]);
      const paid = await pool.query('SELECT SUM(coins_balance)::int AS coins FROM users WHERE id = ANY($1)', [users.map((u) => u.id)]);
      expect(paid.rows[0].coins).toBe(1000);
    });

    it('also after the paid account is deleted', async () => {
      const first = await readyUser('+923001116663');
      expect(await claim(first)).toBe(200);
      await pool.query('DELETE FROM users WHERE id = $1', [first.id]);
      expect(await claim(await readyUser('+923001116663'))).toBe(400);
    });

    it('also when it was paid before this rule', async () => {
      const old = await readyUser('+923001116664');
      await pool.query('UPDATE users SET welcome_bonus_claimed = TRUE WHERE id = $1', [old.id]);
      expect(await claim(await readyUser('+923001116664'))).toBe(400);
    });

    it('and another number can still be used after a refusal', async () => {
      expect(await claim(await readyUser('+923001116665'))).toBe(200);
      const u = await readyUser('+923001116665');
      expect(await claim(u)).toBe(400);
      await verifyPhone(u.id, '+923001116666');
      expect(await claim(u)).toBe(200);
    });
  });

  it('a flood of messages is stopped, and the sender hears why', async () => {
    const { roomId, sa, sb } = await chatOfTwo();
    for (let i = 0; i < 60; i += 1) sa.emit('send_message', { roomId, text: `spam ${i}`, clientTempId: `t${i}` });
    await next(sa, 'error_message');
    await settle();
    await settle();
    expect(saw(sb, 'new_message').length).toBe(30);
    expect(saw(sa, 'error_message')[0].data).toMatchObject({ clientTempId: 't30', error: expect.stringContaining('too fast') });
  });

  it('a wrong id gets an answer without words from the database', async () => {
    const u = await newUser();
    const res = await call('get', '/api/auth/profile/abc', u);
    expect([res.status, res.body]).toEqual([400, { error: 'Invalid request' }]);
    const admin = await requestApp(app, 'get', '/api/admin/users/abc/chats', { headers: { 'X-Admin-Key': env.adminKey } });
    expect(admin.status).toBe(400);
  });
});
