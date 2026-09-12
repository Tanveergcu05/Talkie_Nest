import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../server/config/env.js';
import { hashPassword } from '../server/utils/password.js';
import {
  memoryStore,
  resetMemoryStoreForTests,
  setUseMemoryStoreForTests,
} from '../server/store/memory.js';
import {
  addCooldown,
  clearCooldown,
  getMatchResult,
  joinQueue,
  leaveQueue,
  openChatWithPeer,
  peekMatchResult,
  tryAiFallback,
} from '../server/services/matchService.js';

const envMut = env as {
  matchQueueTimeoutSeconds: number;
  aiFallbackEnabled: boolean;
};

function register(name: string, gender = 'Male') {
  return memoryStore.register({
    fullName: name,
    age: 24,
    gender,
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

describe('matchService (File 1 Phase 5)', () => {
  const prevTimeout = env.matchQueueTimeoutSeconds;
  const prevAi = env.aiFallbackEnabled;

  beforeEach(() => {
    resetMemoryStoreForTests();
    setUseMemoryStoreForTests(true);
    envMut.matchQueueTimeoutSeconds = prevTimeout;
    envMut.aiFallbackEnabled = true;
  });

  afterEach(() => {
    envMut.matchQueueTimeoutSeconds = prevTimeout;
    envMut.aiFallbackEnabled = prevAi;
  });

  it('returns null while a single searcher waits', async () => {
    const a = register('Queue Solo');
    expect(await joinQueue(a.id, 'sock-a')).toBeNull();
  });

  it('pairs two waiting users into a p2p match', async () => {
    const a = register('Queue Alice');
    const b = register('Queue Bob');
    expect(await joinQueue(a.id, 'sock-a')).toBeNull();
    const match = await joinQueue(b.id, 'sock-b');
    expect(match).not.toBeNull();
    expect(match!.mode).toBe('p2p');
    expect(match!.peer.id).toBe(a.id);
    expect(match!.roomId).toBeTruthy();
    expect(match!.chatId).toBeTruthy();
  });

  it('leaveQueue prevents a later searcher from pairing with them', async () => {
    const a = register('Leave Alice');
    const b = register('Leave Bob');
    await joinQueue(a.id, 'sock-a');
    await leaveQueue(a.id);
    expect(await joinQueue(b.id, 'sock-b')).toBeNull();
  });

  it('does not rematch users who are on cooldown', async () => {
    const a = register('Cool Alice');
    const b = register('Cool Bob');
    await addCooldown(a.id, b.id);
    await joinQueue(a.id, 'sock-a');
    expect(await joinQueue(b.id, 'sock-b')).toBeNull();
    await clearCooldown(a.id, b.id);
    const match = await joinQueue(b.id, 'sock-b');
    expect(match?.mode).toBe('p2p');
    expect(match?.peer.id).toBe(a.id);
  });

  it('does not pair blocked users', async () => {
    const a = register('Block Alice');
    const b = register('Block Bob');
    memoryStore.blockUser(a.id, b.id);
    await joinQueue(a.id, 'sock-a');
    expect(await joinQueue(b.id, 'sock-b')).toBeNull();
  });

  it('does not pair a flagged user', async () => {
    const a = register('Flag Alice');
    const b = register('Flag Bob');
    memoryStore.setFlagged(a.id, true);
    await joinQueue(a.id, 'sock-a');
    expect(await joinQueue(b.id, 'sock-b')).toBeNull();
  });

  it('getMatchResult consumes a pending result; peek does not', async () => {
    const a = register('Peek Alice');
    const b = register('Peek Bob');
    await joinQueue(a.id, 'sock-a');
    await joinQueue(b.id, 'sock-b');
    const peeked = await peekMatchResult(a.id);
    expect(peeked?.peer.id).toBe(b.id);
    expect((await peekMatchResult(a.id))?.peer.id).toBe(b.id);
    const consumed = await getMatchResult(a.id);
    expect(consumed?.peer.id).toBe(b.id);
    expect(await getMatchResult(a.id)).toBeNull();
  });

  it('falls back to an AI partner after the queue timeout when alone', async () => {
    envMut.matchQueueTimeoutSeconds = 0;
    const a = register('Ai Solo', 'Female');
    const match = await joinQueue(a.id, 'sock-a');
    expect(match?.mode).toBe('ai_test');
    expect(match?.peer.name).toBeTruthy();
  });

  it('does not give an AI partner when another real searcher is waiting', async () => {
    const a = register('Ai Wait A');
    const b = register('Ai Wait B');
    await joinQueue(a.id, 'sock-a');
    envMut.matchQueueTimeoutSeconds = 0;
    const fallback = await tryAiFallback(b.id);
    expect(fallback?.mode).toBe('p2p');
    expect(fallback?.peer.id).toBe(a.id);
  });

  it('skips AI fallback when the feature flag is off', async () => {
    envMut.aiFallbackEnabled = false;
    envMut.matchQueueTimeoutSeconds = 0;
    const a = register('Ai Off');
    expect(await joinQueue(a.id, 'sock-a')).toBeNull();
    expect(await tryAiFallback(a.id)).toBeNull();
  });

  it('openChatWithPeer opens a locked room and reuses it', async () => {
    const a = register('Open Alice');
    const b = register('Open Bob');
    const first = await openChatWithPeer(a.id, b.id);
    expect(first?.created).toBe(true);
    const second = await openChatWithPeer(a.id, b.id);
    expect(second?.created).toBe(false);
    expect(second?.roomId).toBe(first?.roomId);
    expect(memoryStore.getChat(first!.roomId)?.is_locked).toBe(true);
  });

  it('openChatWithPeer returns null when either user blocked the other', async () => {
    const a = register('Open Block A');
    const b = register('Open Block B');
    memoryStore.blockUser(b.id, a.id);
    expect(await openChatWithPeer(a.id, b.id)).toBeNull();
  });
});
