import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { io as ioc, type Socket } from 'socket.io-client';
import { env } from '../server/config/env.js';
import {
  resetMemoryStoreForTests,
  setUseMemoryStoreForTests,
  memoryStore,
} from '../server/store/memory.js';
import {
  closeSocketServer,
  connectAuthed,
  expectNoEvent,
  onceEvent,
  registerMemUser,
  startSocketServer,
  tokenFor,
  type SocketServerCtx,
} from './helpers/socketHarness.js';

const envMut = env as { matchWindowSeconds: number };

type MatchFound = { roomId: string; chatId: string; mode: string; peer: { id: string } };

describe('socket gameplay loop (File 1 Phase 5)', () => {
  let ctx: SocketServerCtx | null = null;
  let sockets: Socket[] = [];
  const prevWindow = env.matchWindowSeconds;

  beforeEach(() => {
    resetMemoryStoreForTests();
    setUseMemoryStoreForTests(true);
    envMut.matchWindowSeconds = prevWindow;
  });

  afterEach(async () => {
    envMut.matchWindowSeconds = prevWindow;
    if (ctx) await closeSocketServer(ctx, sockets);
    ctx = null;
    sockets = [];
  });

  async function connect(name: string) {
    const user = registerMemUser(name);
    const socket = await connectAuthed(ctx!.url, tokenFor(user));
    sockets.push(socket);
    return { user, socket };
  }

  async function matchPair(nameA = 'Sock Alice', nameB = 'Sock Bob') {
    const a = await connect(nameA);
    const b = await connect(nameB);
    const aFound = onceEvent<MatchFound>(a.socket, 'match_found');
    const aWaiting = onceEvent(a.socket, 'queue_waiting');
    a.socket.emit('join_queue');
    await aWaiting;
    const bFound = onceEvent<MatchFound>(b.socket, 'match_found');
    b.socket.emit('join_queue');
    const [matchA, matchB] = await Promise.all([aFound, bFound]);
    expect(matchA.mode).toBe('p2p');
    expect(matchB.peer.id).toBe(a.user.id);
    return { a, b, roomId: matchA.roomId, chatId: matchA.chatId };
  }

  it('rejects a socket with no token', async () => {
    ctx = await startSocketServer();
    const bad = ioc(ctx.url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(bad);
    const err = await onceEvent<Error>(bad, 'connect_error');
    expect(err.message).toMatch(/Unauthorized|Invalid/i);
  });

  it('matches two queued sockets and delivers match_found to both', async () => {
    ctx = await startSocketServer();
    const { roomId, a, b } = await matchPair();
    expect(roomId).toBeTruthy();
    expect(memoryStore.getChat(roomId)?.user_a_id).toBeTruthy();
    expect([a.user.id, b.user.id]).toContain(memoryStore.getChat(roomId)?.user_b_id);
  });

  it('emits continue_waiting then locks the room when both agree', async () => {
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair();

    const waiting = onceEvent<{ message: string }>(a.socket, 'continue_waiting');
    const peerAsked = onceEvent<{ message: string }>(b.socket, 'peer_continue_request');
    a.socket.emit('decision', { roomId, decision: 'agree' });
    await Promise.all([waiting, peerAsked]);
    expect(memoryStore.getChat(roomId)?.is_locked).toBe(false);

    const lockedA = onceEvent<{ text: string }>(a.socket, 'session_locked');
    const lockedB = onceEvent<{ text: string }>(b.socket, 'session_locked');
    b.socket.emit('decision', { roomId, decision: 'agree' });
    await Promise.all([lockedA, lockedB]);
    expect(memoryStore.getChat(roomId)?.is_locked).toBe(true);
  });

  it('does not wipe a locked room when the timer would have expired', async () => {
    envMut.matchWindowSeconds = 2;
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair();
    const waiting = onceEvent(a.socket, 'continue_waiting');
    a.socket.emit('decision', { roomId, decision: 'agree' });
    await waiting;
    const locked = onceEvent(b.socket, 'session_locked');
    b.socket.emit('decision', { roomId, decision: 'agree' });
    await locked;

    let wiped = false;
    a.socket.on('session_wiped', () => {
      wiped = true;
    });
    await new Promise((r) => setTimeout(r, 2500));
    expect(wiped).toBe(false);
    expect(memoryStore.getChat(roomId)?.is_locked).toBe(true);
  });

  it('wipes the room and adds a cooldown when either user skips', async () => {
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair();
    const wipedA = onceEvent<{ reason: string }>(a.socket, 'session_wiped');
    const wipedB = onceEvent<{ reason: string }>(b.socket, 'session_wiped');
    a.socket.emit('decision', { roomId, decision: 'skip' });
    const [wa, wb] = await Promise.all([wipedA, wipedB]);
    expect(wa.reason).toBe('skip');
    expect(wb.reason).toBe('skip');
    expect(memoryStore.getChat(roomId)).toBeNull();

    expect(await (await import('../server/services/matchService.js')).joinQueue(a.user.id, 'sock-a')).toBeNull();
    expect(await (await import('../server/services/matchService.js')).joinQueue(b.user.id, 'sock-b')).toBeNull();
  });

  it('wipes an unlocked room when the timer hits zero', async () => {
    envMut.matchWindowSeconds = 2;
    ctx = await startSocketServer();
    const a = await connect('Timer Alice');
    const b = await connect('Timer Bob');
    const wipedA = onceEvent<{ reason: string }>(a.socket, 'session_wiped', 5000);
    const wipedB = onceEvent<{ reason: string }>(b.socket, 'session_wiped', 5000);
    const aWaiting = onceEvent(a.socket, 'queue_waiting');
    a.socket.emit('join_queue');
    await aWaiting;
    b.socket.emit('join_queue');
    const [wa, wb] = await Promise.all([wipedA, wipedB]);
    expect(wa.reason).toBe('timeout');
    expect(wb.reason).toBe('timeout');
  });

  it('acks a message to the sender and delivers it to the peer', async () => {
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair();
    const ack = onceEvent<{ text: string; sender: string }>(a.socket, 'message_ack');
    const incoming = onceEvent<{ text: string; sender: string }>(b.socket, 'new_message');
    a.socket.emit('send_message', { roomId, text: 'hello there' });
    const [acked, peerMsg] = await Promise.all([ack, incoming]);
    expect(acked.text).toBe('hello there');
    expect(acked.sender).toBe('user');
    expect(peerMsg.text).toBe('hello there');
    expect(peerMsg.sender).toBe('matched');
  });

  it('blocks digit messages on the socket path', async () => {
    ctx = await startSocketServer();
    const { a, roomId } = await matchPair();
    const err = onceEvent<{ error: string }>(a.socket, 'error_message');
    a.socket.emit('send_message', { roomId, text: 'call me 03001234567' });
    expect((await err).error).toMatch(/digit/i);
  });

  it('rejects a stranger joining someone else\'s room', async () => {
    ctx = await startSocketServer();
    const { roomId } = await matchPair();
    const stranger = await connect('Sock Stranger');
    const err = onceEvent<{ error: string }>(stranger.socket, 'error_message');
    stranger.socket.emit('join_room', { roomId });
    expect((await err).error).toMatch(/not authorized/i);
  });

  it('transfers a gift over the socket and notifies both sides', async () => {
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair();
    memoryStore.loadCoins(a.user.id, 200);
    const sent = onceEvent<{ balance: number; amount: number }>(a.socket, 'gift_sent');
    const coins = onceEvent<{ balance: number }>(b.socket, 'coins_updated');
    const giftMsg = onceEvent<{ text: string }>(b.socket, 'new_message');
    a.socket.emit('send_gift', { roomId, amount: 50 });
    const [gift, updated, msg] = await Promise.all([sent, coins, giftMsg]);
    expect(gift.amount).toBe(50);
    expect(gift.balance).toBe(150);
    expect(updated.balance).toBe(50);
    expect(msg.text).toMatch(/GIFT/);
  });

  it('delivers typing to the peer in the same room', async () => {
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair();
    const typed = onceEvent<{ active: boolean }>(b.socket, 'typing');
    a.socket.emit('typing', { roomId, active: true });
    expect((await typed).active).toBe(true);
  });

  it('does not let a stranger inject typing into someone else\'s room', async () => {
    ctx = await startSocketServer();
    const { a, roomId } = await matchPair();
    const stranger = await connect('Typing Stranger');
    const leak = expectNoEvent(a.socket, 'typing');
    stranger.socket.emit('typing', { roomId, active: true });
    await leak;
  });

  it('does not let a stranger broadcast delete-for-everyone into a foreign room', async () => {
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair('Del Alice', 'Del Bob');
    const ack = onceEvent<{ id: string }>(a.socket, 'message_ack');
    a.socket.emit('send_message', { roomId, text: 'keep this' });
    const { id } = await ack;

    const stranger = await connect('Del Stranger');
    const leak = expectNoEvent(b.socket, 'message_deleted');
    stranger.socket.emit('delete_message', { messageId: id, scope: 'everyone', roomId });
    await leak;
    expect(memoryStore.getMessage(id)?.is_deleted).toBe(false);
  });

  it('broadcasts delete-for-everyone only to the message\'s real room, not a spoofed roomId', async () => {
    ctx = await startSocketServer();
    const pair1 = await matchPair('Room1 A', 'Room1 B');
    const pair2 = await matchPair('Room2 C', 'Room2 D');
    const ack = onceEvent<{ id: string }>(pair1.a.socket, 'message_ack');
    pair1.a.socket.emit('send_message', { roomId: pair1.roomId, text: 'secret note' });
    const { id } = await ack;

    const peerDeleted = onceEvent<{ messageId: string; scope: string }>(pair1.b.socket, 'message_deleted');
    const foreignLeak = expectNoEvent(pair2.a.socket, 'message_deleted');
    pair1.a.socket.emit('delete_message', {
      messageId: id,
      scope: 'everyone',
      roomId: pair2.roomId,
    });
    const deleted = await peerDeleted;
    await foreignLeak;
    expect(deleted.messageId).toBe(id);
    expect(deleted.scope).toBe('everyone');
    expect(memoryStore.getMessage(id)?.is_deleted).toBe(true);
  });

  it('does not let a stranger emit view-once-opened into a foreign room', async () => {
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair('VO Alice', 'VO Bob');
    const ack = onceEvent<{ id: string }>(a.socket, 'message_ack');
    a.socket.emit('send_message', { roomId, text: 'photo', type: 'view-once' });
    const { id } = await ack;

    const stranger = await connect('VO Stranger');
    const leak = expectNoEvent(a.socket, 'view_once_opened');
    stranger.socket.emit('view_once_opened', { messageId: id, roomId });
    await leak;
    expect(memoryStore.getMessage(id)?.deleted_for).not.toBe('viewed');
  });

  it('notifies the sender of view-once-opened in the real room, not a spoofed roomId', async () => {
    ctx = await startSocketServer();
    const pair1 = await matchPair('VO1 A', 'VO1 B');
    const pair2 = await matchPair('VO2 C', 'VO2 D');
    const ack = onceEvent<{ id: string }>(pair1.a.socket, 'message_ack');
    pair1.a.socket.emit('send_message', { roomId: pair1.roomId, text: 'snap', type: 'view-once' });
    const { id } = await ack;

    const opened = onceEvent<{ messageId: string }>(pair1.a.socket, 'view_once_opened');
    const foreignLeak = expectNoEvent(pair2.a.socket, 'view_once_opened');
    pair1.b.socket.emit('view_once_opened', { messageId: id, roomId: pair2.roomId });
    expect((await opened).messageId).toBe(id);
    await foreignLeak;
  });
});
