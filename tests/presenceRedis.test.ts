import { describe, it, expect, vi, beforeAll } from 'vitest';

const zscore = vi.fn();
let execResult: Array<[Error | null, unknown]> = [];

vi.mock('../server/redis/client.js', () => ({
  KEYS: { presence: 'online_users' },
  getRedis: () => ({
    pipeline: () => {
      const pipe = {
        zscore: (...args: unknown[]) => { zscore(...args); return pipe; },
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

  it('uses one pipeline of ZSCORE calls (works on any Redis version)', async () => {
    execResult = [[null, String(Date.now() + 5000)], [null, null]];
    const map = await svc.getOnlineMap(['a', 'b']);
    expect(map).toEqual({ a: true, b: false });
    expect(zscore).toHaveBeenCalledTimes(2);
    expect(zscore).toHaveBeenCalledWith('online_users', 'a');
  });

  it('treats an expired entry as offline', async () => {
    execResult = [[null, String(Date.now() - 1)]];
    expect(await svc.getOnlineMap(['a'])).toEqual({ a: false });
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
