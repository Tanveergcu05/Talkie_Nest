import { describe, it, expect, vi, beforeAll } from 'vitest';

const sismember = vi.fn();
let execResult: Array<[Error | null, unknown]> = [];

vi.mock('../server/redis/client.js', () => ({
  KEYS: { onlineUsers: 'online_users' },
  getRedis: () => ({
    pipeline: () => {
      const pipe = {
        sismember: (...args: unknown[]) => { sismember(...args); return pipe; },
        exec: async () => execResult,
      };
      return pipe;
    },
  }),
}));

describe('matchService.getOnlineMap (Redis path)', () => {
  let svc: typeof import('../server/services/matchService.js');

  beforeAll(async () => {
    const { setUseMemoryStoreForTests } = await import('../server/store/memory.js');
    setUseMemoryStoreForTests(false);
    svc = await import('../server/services/matchService.js');
  }, 120_000);

  it('uses one pipeline of SISMEMBER calls (works on any Redis version)', async () => {
    execResult = [[null, 1], [null, 0]];
    const map = await svc.getOnlineMap(['a', 'b']);
    expect(map).toEqual({ a: true, b: false });
    expect(sismember).toHaveBeenCalledTimes(2);
    expect(sismember).toHaveBeenCalledWith('online_users', 'a');
  });

  it('throws if Redis reports an error so the route answers 500 (client keeps old values)', async () => {
    execResult = [[new Error('boom'), null]];
    await expect(svc.getOnlineMap(['a'])).rejects.toThrow('boom');
  });

  it('normalizePresenceIds validates the body', () => {
    expect(svc.normalizePresenceIds('x')).toBeNull();
    expect(svc.normalizePresenceIds(new Array(svc.PRESENCE_BATCH_MAX + 1).fill('a'))).toBeNull();
    expect(svc.normalizePresenceIds([' a ', 'a', 'x'.repeat(65), 7])).toEqual(['a']);
  });
});
