/** Presence, matching and timed chats survive bad networks and server restarts. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../server/config/env.js';
import { EXPIRY_GRACE_SECONDS, EXTENSION_SECONDS } from '../server/constants/chat.js';
import { pool } from '../server/db/pool.js';
import { getRedis, KEYS } from '../server/redis/client.js';
import * as match from '../server/services/matchService.js';
import { requestApp } from './helpers/http.js';
import {
  app, connect, createChat, joinRoom, newUser, prepareServices, resetClients, restartServer,
  saw, settle, startStack, stopStack, waitFor, type TestUser,
} from './helpers/stack.js';

const servicesAvailable = await prepareServices();

const post = <T = any>(user: TestUser, path: string, body: unknown = {}) => requestApp<T>(app, 'POST', path, {
  headers: { Authorization: `Bearer ${user.token}` }, body,
});
const setExpiry = (roomId: string, seconds: number) => pool.query(
  "UPDATE chats SET expires_at = NOW() + $2 * INTERVAL '1 second' WHERE room_id = $1", [roomId, seconds],
);
const chatRow = async (roomId: string) => (
  await pool.query('SELECT is_locked, expires_at, extension_count FROM chats WHERE room_id = $1', [roomId])
).rows[0];

describe.skipIf(!servicesAvailable)('phase 2: reliable chat', () => {
  beforeAll(startStack, 60_000);
  beforeEach(resetClients);
  afterAll(stopStack);

  describe('online status', () => {
    it('stays online while one of two connections is open', async () => {
      const u = await newUser();
      const old = await connect(u);
      const fresh = await connect(u);
      await settle();
      old.close();
      await settle();
      expect(await match.isUserOnline(u.id)).toBe(true);
      expect(await match.isUserConnected(u.id)).toBe(true);
      fresh.close();
      await settle();
      expect(await match.isUserOnline(u.id)).toBe(false);
    });

    it('hides a short network blip from the other person', async () => {
      const [a, b] = [await newUser(), await newUser()];
      const { roomId } = await createChat(a.id, b.id);
      const [sa, sb] = [await connect(a), await connect(b)];
      await joinRoom(sa, roomId);
      await joinRoom(sb, roomId);
      (env as { reconnectGraceSeconds: number }).reconnectGraceSeconds = 0.6;
      try {
        sa.seen.length = 0;
        sb.close();
        await settle();
        await connect(b);
        await new Promise((r) => setTimeout(r, 700));
        expect(saw(sa, 'peer_status').filter((e) => e.data.online === false)).toEqual([]);
        expect(await match.isUserOnline(b.id)).toBe(true);
      } finally {
        (env as { reconnectGraceSeconds: number }).reconnectGraceSeconds = 0;
      }
    });

    it('forgets connections of a server that crashed', async () => {
      const u = await newUser();
      // What a crash leaves behind, after its time is up.
      await getRedis().zadd(KEYS.presence, Date.now() - 1, u.id);
      await getRedis().zadd(KEYS.connections(u.id), Date.now() - 1, 'dead-socket');
      expect(await match.isUserOnline(u.id)).toBe(false);
      expect(await match.isUserConnected(u.id)).toBe(false);
      expect(await match.getOnlineUserIds()).not.toContain(u.id);
      expect(await match.getOnlineCount()).toBe(0);
    });

    it('does not make an offline user look online when their chat ends', async () => {
      const u = await newUser();
      await match.setUserFree(u.id);
      expect(await match.isUserOnline(u.id)).toBe(false);
    });

    it('reaches every connection of a user', async () => {
      const [a, b] = [await newUser(), await newUser()];
      const { roomId } = await createChat(a.id, b.id);
      const [sa, b1, b2] = [await connect(a), await connect(b), await connect(b)];
      await joinRoom(sa, roomId);
      sa.emit('send_message', { roomId, text: '5 baje milte hain' });
      await waitFor(() => saw(b1, 'inbox_message').length === 1 && saw(b2, 'inbox_message').length === 1, 'both phones');
    });
  });

  describe('chat invites', () => {
    it('come only when somebody is really searching, and not again and again', async () => {
      const [seeker, idle] = [await newUser(), await newUser()];
      const idleSocket = await connect(idle);
      const seekerSocket = await connect(seeker);
      idleSocket.emit('set_free');
      await settle();
      expect(saw(idleSocket, 'chat_invite')).toHaveLength(0);
      expect(saw(seekerSocket, 'chat_invite')).toHaveLength(0);

      seekerSocket.emit('join_queue');
      await waitFor(() => saw(idleSocket, 'chat_invite').length === 1, 'the invite');
      seekerSocket.emit('leave_queue');
      seekerSocket.emit('join_queue');
      await settle();
      expect(saw(idleSocket, 'chat_invite')).toHaveLength(1);
      expect(saw(seekerSocket, 'chat_invite')).toHaveLength(0);
    });

    it('do not go to somebody who blocked the person searching', async () => {
      const [seeker, blocker] = [await newUser(), await newUser()];
      await pool.query('INSERT INTO blocked_users (user_id, blocked_user_id) VALUES ($1, $2)', [blocker.id, seeker.id]);
      const blockerSocket = await connect(blocker);
      const seekerSocket = await connect(seeker);
      seekerSocket.emit('join_queue');
      await waitFor(() => saw(seekerSocket, 'queue_waiting').length === 1, 'the queue');
      await settle();
      expect(saw(blockerSocket, 'chat_invite')).toHaveLength(0);
    });
  });

  describe('matching', () => {
    it('tells a waiting socket user at once when somebody matches over HTTP', async () => {
      const [waiting, polling] = [await newUser(), await newUser()];
      const socket = await connect(waiting);
      socket.emit('join_queue');
      await waitFor(() => saw(socket, 'queue_waiting').length > 0, 'waiting state');
      const res = await post(polling, '/api/match/join');
      await waitFor(() => saw(socket, 'match_found').length > 0, 'match');
      expect(saw(socket, 'match_found')[0].data.roomId).toBe(res.body.roomId);
      expect(saw(socket, 'match_found')[0].data.peer.id).toBe(polling.id);
    });

    it('does not match a new person with somebody who just closed the app', async () => {
      const [gone, fresh] = [await newUser(), await newUser()];
      const goneSocket = await connect(gone);
      (env as { reconnectGraceSeconds: number }).reconnectGraceSeconds = 1;
      try {
        goneSocket.emit('join_queue');
        await waitFor(() => saw(goneSocket, 'queue_waiting').length > 0, 'waiting state');
        goneSocket.close();
        await settle();
        const freshSocket = await connect(fresh);
        freshSocket.emit('join_queue');
        await waitFor(() => saw(freshSocket, 'queue_waiting').length > 0, 'waiting state');
        expect(saw(freshSocket, 'match_found')).toEqual([]);

        // Back within a moment: they meet after all.
        const back = await connect(gone);
        back.emit('join_queue');
        await waitFor(() => saw(back, 'match_found').length > 0, 'match');
      } finally {
        (env as { reconnectGraceSeconds: number }).reconnectGraceSeconds = 0;
      }
    });

    it('keeps the match for someone who was offline for a moment', async () => {
      const [a, b] = [await newUser(), await newUser()];
      expect((await post(a, '/api/match/join')).body).toEqual({ status: 'waiting' });
      const socket = await connect(b);
      socket.emit('join_queue');
      await waitFor(() => saw(socket, 'match_found').length > 0, 'match');
      const res = await post(a, '/api/match/join');
      expect(res.body.roomId).toBe(saw(socket, 'match_found')[0].data.roomId);
    });

    it('never adds an AI partner without being asked', async () => {
      const u = await newUser();
      await post(u, '/api/match/join');
      await getRedis().set(KEYS.queueWait(u.id), String(Date.now() - 60_000), 'EX', 120);
      expect((await post(u, '/api/match/join')).body).toEqual({ status: 'waiting' });
      const socket = await connect(u);
      socket.emit('join_queue');
      await waitFor(() => saw(socket, 'queue_waiting').length > 0, 'waiting state');
      expect(saw(socket, 'match_found')).toEqual([]);
      expect((await post(u, '/api/match/ai-fallback')).status).toBe(404);
      env.aiFallbackEnabled = true;
      try {
        expect((await post(u, '/api/match/ai-fallback')).body.mode).toBe('ai_test');
      } finally {
        env.aiFallbackEnabled = false;
      }
    });
  });

  describe('timed chats', () => {
    async function openChat() {
      const [a, b] = [await newUser(), await newUser()];
      const { roomId } = await createChat(a.id, b.id);
      const [sa, sb] = [await connect(a), await connect(b)];
      await joinRoom(sa, roomId);
      await joinRoom(sb, roomId);
      return { a, b, roomId, sa, sb };
    }

    it('keeps counting down after a server restart, and ends an old chat', async () => {
      const { a, roomId } = await openChat();
      const old = await openChat();
      await setExpiry(roomId, 40);
      await setExpiry(old.roomId, -EXPIRY_GRACE_SECONDS - 1);
      await restartServer();
      const socket = await connect(a);
      await joinRoom(socket, roomId);
      await waitFor(() => saw(socket, 'timer_tick').length > 1, 'ticks');
      const left = saw(socket, 'timer_tick').at(-1)!.data;
      expect(left.roomId).toBe(roomId);
      expect(left.secondsLeft).toBeGreaterThan(30);
      expect(left.secondsLeft).toBeLessThanOrEqual(40);
      for (let i = 0; i < 40 && await chatRow(old.roomId); i += 1) await new Promise((r) => setTimeout(r, 100));
      expect(await chatRow(old.roomId)).toBeUndefined();
    });

    it('gives time to answer, then ends the chat for both', async () => {
      const { a, roomId, sa, sb } = await openChat();
      await setExpiry(roomId, -5);
      await joinRoom(sa, roomId);
      sa.emit('join_room', { roomId });
      await waitFor(() => saw(sb, 'timer_tick').some((e) => e.data.secondsLeft === 0), 'zero');
      expect(await chatRow(roomId)).toBeDefined();
      await setExpiry(roomId, -EXPIRY_GRACE_SECONDS - 1);
      sa.emit('join_room', { roomId });
      await waitFor(() => saw(sa, 'session_wiped').length > 0 && saw(sb, 'session_wiped').length > 0, 'end');
      expect(saw(sb, 'session_wiped')[0].data).toEqual({ roomId, reason: 'timeout' });
      expect(await chatRow(roomId)).toBeUndefined();
      expect(await match.isUserOnline(a.id)).toBe(true);
    });

    it('extends for both people, once per prompt and twice at most', async () => {
      const { roomId, sa, sb } = await openChat();
      sa.emit('extend_chat', { roomId }); // too early: 90 seconds are left
      await settle();
      expect((await chatRow(roomId)).extension_count).toBe(0);
      for (let round = 1; round <= 3; round += 1) {
        await setExpiry(roomId, -1);
        sa.emit('extend_chat', { roomId });
        sb.emit('extend_chat', { roomId });
        await settle();
        expect((await chatRow(roomId)).extension_count).toBe(Math.min(round, 2));
      }
      expect(saw(sb, 'chat_extended').map((e) => e.data)).toEqual([
        { roomId, secondsLeft: EXTENSION_SECONDS, extensionCount: 1 },
        { roomId, secondsLeft: EXTENSION_SECONDS, extensionCount: 2 },
      ]);
      const stranger = await connect(await newUser());
      await pool.query('UPDATE chats SET extension_count = 0 WHERE room_id = $1', [roomId]);
      stranger.emit('extend_chat', { roomId });
      await settle();
      expect((await chatRow(roomId)).extension_count).toBe(0);
    });

    it('locks the chat when both agree at the same moment', async () => {
      for (let i = 0; i < 5; i += 1) {
        const { roomId, sa, sb } = await openChat();
        sa.emit('decision', { roomId, decision: 'agree' });
        sb.emit('decision', { roomId, decision: 'agree' });
        await waitFor(() => saw(sa, 'session_locked').length > 0 && saw(sb, 'session_locked').length > 0, 'lock');
        expect(await chatRow(roomId)).toMatchObject({ is_locked: true, expires_at: null });
      }
    });

    it('ends the chat for both on skip, and does not match them again', async () => {
      const { a, b, roomId, sa, sb } = await openChat();
      sa.emit('decision', { roomId, decision: 'skip' });
      await waitFor(() => saw(sb, 'session_wiped').length > 0, 'skip');
      expect(saw(sb, 'session_wiped')[0].data).toEqual({ roomId, reason: 'skip' });
      await match.joinQueue(a.id);
      expect(await match.joinQueue(b.id)).toBeNull();
    });

    it('tells a person who continues after the other one left', async () => {
      const { roomId, sa } = await openChat();
      await pool.query('DELETE FROM chats WHERE room_id = $1', [roomId]);
      sa.emit('decision', { roomId, decision: 'agree' });
      await waitFor(() => saw(sa, 'room_unavailable').length > 0, 'the answer');
    });

    it('tells a phone that is not back in the room yet about a skip', async () => {
      const { b, roomId, sa } = await openChat();
      const reconnected = await connect(b);
      sa.emit('decision', { roomId, decision: 'skip' });
      await waitFor(() => saw(reconnected, 'session_wiped').length > 0, 'skip');
    });

    it('tells who already continued: after a reconnect, and when that person left the screen', async () => {
      const { a, roomId, sa, sb } = await openChat();
      sa.emit('decision', { roomId, decision: 'agree' });
      await waitFor(() => saw(sb, 'peer_continue_request').length > 0, 'the question');
      sa.disconnect();
      const back = await connect(a);
      sb.emit('decision', { roomId, decision: 'agree' });
      await waitFor(() => saw(back, 'inbox_message').length > 0, 'the kept chat');
      expect(saw(back, 'inbox_message')[0].data).toMatchObject({ roomId, isLocked: true });

      const next = await openChat();
      next.sa.emit('decision', { roomId: next.roomId, decision: 'agree' });
      await waitFor(() => saw(next.sa, 'continue_waiting').length > 0, 'the answer');
      next.sb.emit('join_room', { roomId: next.roomId });
      await waitFor(() => saw(next.sb, 'peer_continue_request').length > 1, 'the question again');

      // The app stays connected and in the room when only the chat screen is closed.
      next.sb.emit('decision', { roomId: next.roomId, decision: 'agree' });
      await waitFor(() => saw(next.sa, 'inbox_message').length > 0, 'the kept chat on the same connection');
    });

    it('reaches a phone that has just reconnected and does not count as connected yet', async () => {
      const { a, roomId, sb } = await openChat();
      const phone = await connect(a);
      await settle();
      await getRedis().del(KEYS.connections(a.id));
      sb.emit('send_message', { roomId, text: 'hello' });
      await waitFor(() => saw(phone, 'inbox_message').length > 0, 'the message');
    });

    it('gives a phone that was offline the chat that was kept meanwhile', async () => {
      const { a, b, roomId, sa, sb } = await openChat();
      sa.emit('decision', { roomId, decision: 'agree' });
      await waitFor(() => saw(sb, 'peer_continue_request').length > 0, 'the question');
      sa.disconnect();
      sb.emit('decision', { roomId, decision: 'agree' });
      await waitFor(() => saw(sb, 'session_locked').length > 0, 'lock');
      const back = await connect(a);
      await waitFor(() => saw(back, 'kept_chats').length > 0, 'the kept chat');
      expect(saw(back, 'kept_chats')[0].data).toEqual([expect.objectContaining({ roomId, fromUserId: b.id })]);
    });

    it('closing the screen ends an open chat, but never one that both kept', async () => {
      const open = await openChat();
      open.sa.emit('decision', { roomId: open.roomId, decision: 'leave' });
      await waitFor(() => saw(open.sb, 'session_wiped').length > 0, 'leave');

      const kept = await openChat();
      await pool.query('UPDATE chats SET is_locked = TRUE WHERE room_id = $1', [kept.roomId]);
      kept.sa.emit('decision', { roomId: kept.roomId, decision: 'leave' });
      await settle();
      expect(await chatRow(kept.roomId)).toMatchObject({ is_locked: true });
    });
  });

  it('says whether the chat of a new message is already kept', async () => {
    const [ann, bea] = [await newUser(), await newUser()];
    const { roomId } = await createChat(ann.id, bea.id);
    const [annSocket, beaSocket] = [await connect(ann), await connect(bea)];
    await joinRoom(annSocket, roomId);
    annSocket.emit('send_message', { roomId, text: 'first' });
    await waitFor(() => saw(beaSocket, 'inbox_message').length === 1, 'the first message');
    await pool.query('UPDATE chats SET is_locked = TRUE WHERE room_id = $1', [roomId]);
    annSocket.emit('send_message', { roomId, text: 'second' });
    await waitFor(() => saw(beaSocket, 'inbox_message').length === 2, 'the second message');
    expect(saw(beaSocket, 'inbox_message').map((e) => e.data.isLocked)).toEqual([false, true]);
  });

  it('blocks phone numbers, also when split over messages, but not normal numbers', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const { roomId } = await createChat(a.id, b.id);
    const s = await connect(a);
    await joinRoom(s, roomId);
    let count = 0;
    const send = async (text: string) => {
      s.seen.length = 0;
      count += 1;
      s.emit('send_message', { roomId, text, clientTempId: `t${count}` });
      await waitFor(() => saw(s, 'message_ack').length + saw(s, 'error_message').length > 0, text);
      return saw(s, 'message_ack').length === 1;
    };
    expect(await send('5 baje, 25 log')).toBe(true);
    expect(await send('zero three zero one two three four five')).toBe(false);
    expect(await send('0301')).toBe(true);
    expect(await send('2345678')).toBe(false);
    expect(await send('acha')).toBe(true);
    expect(await send('2345')).toBe(true);
    expect(await send('x'.repeat(5000))).toBe(false);
  });
});
