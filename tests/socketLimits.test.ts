import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io-client';
import {
  MAX_CHAT_MESSAGE_CHARS,
  MESSAGE_RATE_LIMIT_ERROR,
  MESSAGE_TOO_LONG_ERROR,
  SEND_MESSAGE_BUCKET_CAPACITY,
  SEND_MESSAGE_REFILL_MS,
} from '../server/constants/chatLimits.js';
import {
  resetSendMessageLimitsForTests,
  takeSendMessageToken,
} from '../server/sockets/sendMessageLimit.js';
import {
  resetMemoryStoreForTests,
  setUseMemoryStoreForTests,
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

type MatchFound = { roomId: string; chatId: string; mode: string; peer: { id: string } };

describe('send_message token bucket', () => {
  beforeEach(() => {
    resetSendMessageLimitsForTests();
  });

  it('allows a burst then denies until refill', () => {
    const now = 1_000_000;
    for (let i = 0; i < SEND_MESSAGE_BUCKET_CAPACITY; i++) {
      expect(takeSendMessageToken('sock-a', now)).toBe(true);
    }
    expect(takeSendMessageToken('sock-a', now)).toBe(false);
    expect(takeSendMessageToken('sock-a', now + SEND_MESSAGE_REFILL_MS)).toBe(true);
    expect(takeSendMessageToken('sock-b', now)).toBe(true);
  });
});

describe('socket message size and flood limits (File 2 Phase 4)', () => {
  let ctx: SocketServerCtx | null = null;
  let sockets: Socket[] = [];

  beforeEach(() => {
    resetMemoryStoreForTests();
    setUseMemoryStoreForTests(true);
  });

  afterEach(async () => {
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

  async function matchPair() {
    const a = await connect('Limit Alice');
    const b = await connect('Limit Bob');
    const aFound = onceEvent<MatchFound>(a.socket, 'match_found');
    const aWaiting = onceEvent(a.socket, 'queue_waiting');
    a.socket.emit('join_queue');
    await aWaiting;
    const bFound = onceEvent<MatchFound>(b.socket, 'match_found');
    b.socket.emit('join_queue');
    const [matchA] = await Promise.all([aFound, bFound]);
    return { a, b, roomId: matchA.roomId };
  }

  it('rejects a send_message body over the composer cap', async () => {
    ctx = await startSocketServer();
    const { a, b, roomId } = await matchPair();
    const err = onceEvent<{ error: string }>(a.socket, 'error_message');
    const leak = expectNoEvent(b.socket, 'new_message', 600);
    a.socket.emit('send_message', { roomId, text: 'a'.repeat(MAX_CHAT_MESSAGE_CHARS + 1) });
    expect((await err).error).toBe(MESSAGE_TOO_LONG_ERROR);
    await leak;
  });

  it('ignores send_message flood after the per-socket burst', async () => {
    ctx = await startSocketServer();
    const { a, roomId } = await matchPair();
    const acks: unknown[] = [];
    const rateLimited: string[] = [];
    a.socket.on('message_ack', (payload) => { acks.push(payload); });
    a.socket.on('error_message', (payload: { error?: string }) => {
      if (payload?.error === MESSAGE_RATE_LIMIT_ERROR) rateLimited.push(payload.error);
    });

    const extra = 3;
    const total = SEND_MESSAGE_BUCKET_CAPACITY + extra;
    for (let i = 0; i < total; i++) {
      a.socket.emit('send_message', { roomId, text: `hello ${'x'.repeat(i + 1)}` });
    }

    await vi.waitFor(() => {
      expect(acks.length + rateLimited.length).toBeGreaterThanOrEqual(SEND_MESSAGE_BUCKET_CAPACITY + 1);
    });

    expect(acks.length).toBeLessThanOrEqual(SEND_MESSAGE_BUCKET_CAPACITY);
    expect(rateLimited.length).toBeGreaterThan(0);
  });
});
