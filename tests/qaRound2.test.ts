/** Mistakes found by using the app with two people: messages that came back, friends met as strangers, lost alerts. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pool } from '../server/db/pool.js';
import { clearCooldown, getMatchResult } from '../server/services/matchService.js';
import { savePushToken } from '../server/services/pushService.js';
import { requestApp } from './helpers/http.js';
import {
  app, connect, createChat, joinRoom, newUser, prepareServices, resetClients, saw, settle,
  startStack, stopStack, waitFor, type RecordedSocket, type TestUser,
} from './helpers/stack.js';

const servicesAvailable = await prepareServices();
const call = <T = any>(method: string, path: string, user?: TestUser, body?: unknown) => requestApp<T>(app, method, path, {
  headers: user ? { Authorization: `Bearer ${user.token}` } : {}, body,
});
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe.skipIf(!servicesAvailable)('second round of testing', () => {
  beforeAll(startStack, 60_000);
  beforeEach(resetClients);
  afterAll(stopStack);

  const next = async (socket: RecordedSocket, event: string) => {
    await waitFor(() => saw(socket, event).length > 0, event);
    return saw(socket, event)[0].data;
  };
  async function keptChat() {
    const [a, b] = [await newUser(500), await newUser(500)];
    const { roomId } = await createChat(a.id, b.id);
    await getMatchResult(a.id); // seen by the phone, as in the app
    await pool.query('UPDATE chats SET is_locked = TRUE, expires_at = NULL WHERE room_id = $1', [roomId]);
    return { a, b, roomId };
  }
  async function say(socket: RecordedSocket, roomId: string, text: string): Promise<string> {
    const before = saw(socket, 'message_ack').length;
    socket.emit('send_message', { roomId, text, clientTempId: `t-${text}` });
    await waitFor(() => saw(socket, 'message_ack').length > before, 'ack');
    return saw(socket, 'message_ack').at(-1)!.data.id;
  }
  const historyOf = async (user: TestUser, roomId: string) => {
    const socket = await connect(user);
    await joinRoom(socket, roomId);
    const { messages, deletedIds } = await next(socket, 'chat_history');
    socket.disconnect();
    return { ids: messages.map((m: { id: string }) => m.id), deletedIds };
  };

  it('a message deleted for me stays away, for the sender too, and the other person keeps it', async () => {
    const { a, b, roomId } = await keptChat();
    const sa = await connect(a);
    await joinRoom(sa, roomId);
    const id = await say(sa, roomId, 'only for you');
    sa.emit('delete_message', { messageId: id, scope: 'me' });
    await next(sa, 'message_deleted');
    expect(await historyOf(a, roomId)).toEqual({ ids: [], deletedIds: [id] });
    expect(await historyOf(b, roomId)).toEqual({ ids: [id], deletedIds: [] });
    // Sent again because the answer got lost: it must not be stored a second time.
    await say(sa, roomId, 'only for you');
    expect((await historyOf(b, roomId)).ids).toEqual([id]);
  });

  it('deleting for everyone reaches an app on another screen, and one that was offline', async () => {
    const { a, b, roomId } = await keptChat();
    const [sa, elsewhere] = [await connect(a), await connect(b)];
    await joinRoom(sa, roomId);
    const id = await say(sa, roomId, 'oops');
    sa.emit('delete_message', { messageId: id, scope: 'everyone' });
    expect(await next(elsewhere, 'message_deleted')).toEqual({ roomId, messageId: id, scope: 'everyone' });
    expect(await historyOf(b, roomId)).toEqual({ ids: [], deletedIds: [id] });
  });

  describe('searching', () => {
    const search = async (user: TestUser) => (await call('post', '/api/match/join', user)).body;

    it('two friends meet in the chat they already have', async () => {
      const { a, b, roomId } = await keptChat();
      await clearCooldown(a.id, b.id);
      const [sa, sb] = [await connect(a), await connect(b)];
      sa.emit('join_queue');
      await next(sa, 'queue_waiting');
      sb.emit('join_queue');
      expect((await next(sa, 'match_found')).roomId).toBe(roomId);
      expect((await next(sb, 'match_found')).roomId).toBe(roomId);
      const rooms = await pool.query('SELECT 1 FROM chats WHERE $1 IN (user_a_id, user_b_id)', [a.id]);
      expect(rooms.rowCount).toBe(1);
      sa.emit('decision', { roomId, decision: 'leave' });
      await settle();
      expect((await pool.query('SELECT 1 FROM chats WHERE room_id = $1', [roomId])).rowCount).toBe(1);
    });

    it('somebody new comes before a friend who waited longer', async () => {
      const { a, b } = await keptChat();
      await clearCooldown(a.id, b.id);
      const stranger = await newUser();
      // The two who wait may not meet each other, so both are still there when the search starts.
      await pool.query('INSERT INTO blocked_users (user_id, blocked_user_id) VALUES ($1, $2)', [stranger.id, b.id]);
      await search(b);
      await search(stranger);
      expect((await search(a)).peer.id).toBe(stranger.id);
      await call('post', '/api/match/cancel', b);
    });
  });

  it('a new phone gets every friend, the newest messages first', async () => {
    const [me, old, recent] = [await newUser(), await newUser(), await newUser()];
    for (const [friend, age] of [[old, 40], [recent, 90]] as const) {
      const { roomId } = await createChat(friend.id, me.id);
      await pool.query(
        `UPDATE chats SET is_locked = TRUE, expires_at = NULL, created_at = NOW() - $2 * INTERVAL '1 day' WHERE room_id = $1`,
        [roomId, age],
      );
    }
    const phone = await connect(recent);
    const room = (await pool.query('SELECT room_id FROM chats WHERE user_a_id = $1', [recent.id])).rows[0].room_id;
    await joinRoom(phone, room);
    await say(phone, room, 'still here');
    const kept = await next(await connect(me), 'kept_chats');
    expect(kept.map((k: { fromUserId: string }) => k.fromUserId)).toEqual([recent.id, old.id]);
  });

  it('a phone that was off is told what it missed, until that is opened', async () => {
    const { a, b, roomId } = await keptChat();
    const sa = await connect(a);
    await joinRoom(sa, roomId);
    const [first, second] = [await say(sa, roomId, 'one'), await say(sa, roomId, 'two')];
    const missed = async () => {
      const phone = await connect(b);
      const [{ unread, messages }] = await next(phone, 'kept_chats');
      return { phone, unread, texts: messages.map((m: { text: string }) => m.text) };
    };
    expect(await missed()).toMatchObject({ unread: 2, texts: ['one', 'two'] });
    const { phone } = await missed();
    phone.emit('messages_seen', { roomId, messageIds: [first] });
    await waitFor(() => saw(sa, 'messages_seen').length > 0, 'the ticks');
    expect(await missed()).toMatchObject({ unread: 1, texts: ['two'] });
    sa.emit('delete_message', { messageId: second, scope: 'everyone' });
    await next(sa, 'message_deleted');
    expect(await missed()).toMatchObject({ unread: 0, texts: [] });
  });

  describe('photos', () => {
    it('reach a person in another chat with their time, and say whether the chat is kept', async () => {
      const [a, b] = [await newUser(500), await newUser()];
      const { roomId } = await createChat(a.id, b.id);
      const sb = await connect(b);
      expect((await call('post', '/api/coins/send-media', a, { roomId, imageRef: PIXEL })).status).toBe(200);
      const inbox = await next(sb, 'inbox_message');
      expect(inbox).toMatchObject({ isLocked: false, preview: '📷 Photo' });
      expect(Date.parse(inbox.message.createdAt)).toBeGreaterThan(Date.now() - 60_000);
    });

    it('send a notification when the other app is closed', async () => {
      const { a, b, roomId } = await keptChat();
      await savePushToken(b.id, 'ExponentPushToken[qa-photo]');
      const real = globalThis.fetch;
      const push = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => (
        String(url).includes('exp.host') ? new Response('{"data":{"status":"ok"}}') : real(url, init)
      ));
      try {
        await call('post', '/api/coins/send-media', a, { roomId, imageRef: PIXEL, viewOnce: true });
        await waitFor(() => push.mock.calls.some(([url]) => String(url).includes('exp.host')), 'the push');
        expect(JSON.parse(String(push.mock.calls.find(([url]) => String(url).includes('exp.host'))![1]?.body))).toMatchObject({
          to: 'ExponentPushToken[qa-photo]', body: '👁️ View once', data: { type: 'new_message', roomId },
        });
      } finally {
        push.mockRestore();
      }
    });
  });

  describe('profile', () => {
    const signUp = (extra: object) => call('post', '/api/auth/register', undefined, {
      fullName: 'Qa Person', age: 25, gender: 'Male', interests: ['Music'], password: 'Secret123', ...extra,
    });

    it.each([
      [{ fullName: 'Ali 0301 2345678' }, 'phone number'],
      [{ customUserId: '03012345678' }, 'phone number'],
      [{ gender: 'x'.repeat(500) }, 'Gender must be'],
    ])('refuses %j at sign-up with a clear answer', async (extra, words) => {
      const res = await signUp(extra);
      expect(res.status).toBe(400);
      expect(res.body.error).toContain(words);
    });

    it('answers odd input with 400 and never 500', async () => {
      const u = await newUser();
      for (const body of [{}, { userId: 12 }, { gender: 5 }, { displayName: '+92 301 2345678' }, { userId: '923012345678' }]) {
        expect([body, (await call('PATCH', '/api/auth/me', u, body)).status]).toEqual([body, 400]);
      }
    });

    it('lets a new account correct its name once, then starts the 60 days', async () => {
      const u = await newUser();
      expect((await call('PATCH', '/api/auth/me', u, { displayName: 'Right Name' })).body.user.displayNameChangeDaysLeft).toBe(60);
      expect((await call('PATCH', '/api/auth/me', u, { displayName: 'Third Name' })).status).toBe(400);
    });
  });

  it('the same report again does not fill the list, another reason does count', async () => {
    const { a, b } = await keptChat();
    const report = (reason: string) => call('post', '/api/chat/report', a, { reportedUserId: b.id, reason });
    await report('Spam');
    await report('Spam');
    await report('Harassment');
    const rows = await pool.query('SELECT reason FROM reports WHERE reporter_id = $1', [a.id]);
    expect(new Set(rows.rows.map((r) => r.reason)).size).toBe(rows.rowCount);
    expect(rows.rowCount).toBe(2);
  });

  it('a gift of half a coin is refused, not rounded', async () => {
    const { a, roomId } = await keptChat();
    const sa = await connect(a);
    await joinRoom(sa, roomId);
    sa.emit('send_gift', { roomId, amount: 50.9 });
    expect((await next(sa, 'error_message')).error).toContain('whole number');
    expect((await call('get', '/api/coins/balance', a)).body.balance).toBe(500);
  });
});
