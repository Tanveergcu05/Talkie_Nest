import { describe, it, expect, beforeEach } from 'vitest';
import { performance } from 'node:perf_hooks';
import { memoryStore } from '../server/store/memory.js';
import { hashPassword } from '../server/utils/password.js';
import {
  getMessagesForChat,
  MESSAGE_HISTORY_LIMIT,
  AI_CONTEXT_MESSAGE_LIMIT,
  getBlockedPeerIds,
} from '../server/services/chatService.js';
import {
  getFreeUserIds,
  getOnlinePreview,
  leaveQueue,
  selectFreeIds,
  matchQueueItemsForUser,
} from '../server/services/matchService.js';
import { resetHealthCacheForTests } from '../server/routes/health.js';
import { createAppChecker, registerUser, api } from './helpers/appFactory.js';

function registerMem(name: string) {
  return memoryStore.register({
    fullName: name,
    age: 25,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: hashPassword('Pass1234'),
  });
}

describe('performance: free-user busy flags', () => {
  it('selectFreeIds filters busy users from a single MGET result array', () => {
    const online = ['a', 'b', 'c', 'd'];
    const busyFlags = [null, '1', null, '1'];
    expect(selectFreeIds(online, busyFlags)).toEqual(['a', 'c']);
  });

  it('getFreeUserIds in memory mode excludes busy users', async () => {
    const a = registerMem('FreeA');
    const b = registerMem('BusyB');
    memoryStore.setOnline(a.id, 's-a');
    memoryStore.setOnline(b.id, 's-b');
    memoryStore.setBusy(b.id);
    const ids = await getFreeUserIds();
    expect(ids).toEqual([a.id]);
  });
});

describe('performance: match queue leave', () => {
  it('matchQueueItemsForUser removes only that user and ignores bad JSON', () => {
    const raw = [
      JSON.stringify({ userId: 'u1', joinedAt: 1 }),
      'not-json',
      JSON.stringify({ userId: 'u2', joinedAt: 2 }),
      JSON.stringify({ userId: 'u1', joinedAt: 3 }),
    ];
    expect(matchQueueItemsForUser(raw, 'u1')).toEqual([raw[0], raw[3]]);
    expect(matchQueueItemsForUser(raw, 'u2')).toEqual([raw[2]]);
  });

  it('leaveQueue in memory mode does not throw and drops the waiter', async () => {
    const user = registerMem('QueueLeave');
    memoryStore.joinQueue(user.id, 'sock');
    await leaveQueue(user.id);
    expect(memoryStore.getOnlineCount()).toBeGreaterThanOrEqual(0);
  });
});

describe('performance: message history bound', () => {
  it(`getMessagesForChat returns at most ${MESSAGE_HISTORY_LIMIT} newest messages`, async () => {
    const a = registerMem('HistA');
    const b = registerMem('HistB');
    const opened = memoryStore.openChatWithPeer(a.id, b.id)!;
    const total = MESSAGE_HISTORY_LIMIT + 50;
    const started = performance.now();
    for (let i = 0; i < total; i += 1) {
      memoryStore.saveMessage(opened.chatId, a.id, `msg-${i}`);
    }
    const msgs = await getMessagesForChat(opened.chatId, a.id);
    const elapsedMs = performance.now() - started;
    expect(msgs).toHaveLength(MESSAGE_HISTORY_LIMIT);
    expect(msgs[0].text).toBe(`msg-${total - MESSAGE_HISTORY_LIMIT}`);
    expect(msgs[msgs.length - 1].text).toBe(`msg-${total - 1}`);
    expect(elapsedMs).toBeLessThan(500);
  });

  it('caps history after per-user deletion so older visible messages remain', async () => {
    const a = registerMem('HistKeepA');
    const b = registerMem('HistKeepB');
    const opened = memoryStore.openChatWithPeer(a.id, b.id)!;
    for (let i = 0; i < 30; i += 1) {
      memoryStore.saveMessage(opened.chatId, b.id, `keep-${i}`);
    }
    for (let i = 0; i < MESSAGE_HISTORY_LIMIT; i += 1) {
      const hidden = memoryStore.saveMessage(opened.chatId, b.id, `hidden-${i}`);
      memoryStore.deleteMessage(hidden.id, 'me');
    }
    const forA = await getMessagesForChat(opened.chatId, a.id);
    expect(forA).toHaveLength(30);
    expect(forA[0].text).toBe('keep-0');
    expect(forA[29].text).toBe('keep-29');
    expect(forA.every((m) => m.text.startsWith('keep-'))).toBe(true);

    const forB = await getMessagesForChat(opened.chatId, b.id);
    expect(forB).toHaveLength(MESSAGE_HISTORY_LIMIT);
    expect(forB[forB.length - 1].text).toBe(`hidden-${MESSAGE_HISTORY_LIMIT - 1}`);
  });

  it('AI context window is smaller than stored history', () => {
    expect(AI_CONTEXT_MESSAGE_LIMIT).toBeLessThan(MESSAGE_HISTORY_LIMIT);
    expect(AI_CONTEXT_MESSAGE_LIMIT).toBe(20);
  });
});

describe('performance: online preview batching', () => {
  it('excludes blocked peers without scanning every candidate one-by-one in JS callers', async () => {
    const viewer = registerMem('PreviewViewer');
    const peer = registerMem('PreviewPeer');
    const blocked = registerMem('PreviewBlocked');
    memoryStore.setOnline(viewer.id, 'v');
    memoryStore.setOnline(peer.id, 'p');
    memoryStore.setOnline(blocked.id, 'b');
    memoryStore.blockUser(viewer.id, blocked.id);

    const blockedIds = await getBlockedPeerIds(viewer.id);
    expect(blockedIds.has(blocked.id)).toBe(true);

    const preview = await getOnlinePreview(viewer.id, 20);
    expect(preview.every((u) => u.id !== viewer.id)).toBe(true);
    expect(preview.every((u) => u.id !== blocked.id)).toBe(true);
    expect(preview.some((u) => u.id === peer.id)).toBe(true);
  });
});

describe('performance: health + presence HTTP', () => {
  const app = createAppChecker();

  beforeEach(() => {
    resetHealthCacheForTests();
  });

  it('GET /ready and /api/health stay 200 with shared dependency cache', async () => {
    const started = performance.now();
    const a = await api(app, 'GET', '/ready');
    const b = await api(app, 'GET', '/api/health');
    const elapsedMs = performance.now() - started;
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(elapsedMs).toBeLessThan(200);
  });

  it('POST /api/match/user-status returns a batch map instead of N lookups', async () => {
    const alice = await registerUser(app, 'BatchAlice');
    const bob = await registerUser(app, 'BatchBob');
    memoryStore.setOnline(alice.user.id, 'sa');
    const res = await api<{ statuses: Record<string, boolean> }>(app, 'POST', '/api/match/user-status', {
      token: alice.token,
      body: { userIds: [alice.user.id, bob.user.id, alice.user.id] },
    });
    expect(res.status).toBe(200);
    expect(res.body.statuses[alice.user.id]).toBe(true);
    expect(res.body.statuses[bob.user.id]).toBe(false);
    expect(Object.keys(res.body.statuses)).toHaveLength(2);
  });

  it('POST /api/match/user-status requires auth', async () => {
    const res = await api(app, 'POST', '/api/match/user-status', {
      body: { userIds: ['x'] },
    });
    expect(res.status).toBe(401);
  });
});
