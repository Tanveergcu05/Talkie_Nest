import { describe, it, expect, vi } from 'vitest';
import {
  BATCH_RETRY_AFTER_MS,
  PRESENCE_BATCH_SIZE,
  chunk,
  createPresenceLoader,
  uniqueIds,
} from '../mobile/src/services/presenceBatch';

describe('presenceBatch (mobile batch presence loader)', () => {
  it('dedupes and drops blank ids', () => {
    expect(uniqueIds(['a', 'a', ' ', '', 'b'])).toEqual(['a', 'b']);
  });

  it('chunks by size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('uses one batch request for the whole chat list', async () => {
    const fetchBatch = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, id === 'b'])));
    const fetchOne = vi.fn();
    const load = createPresenceLoader({ fetchBatch, fetchOne });
    const map = await load(['a', 'b', 'c', 'a']);
    expect(map).toEqual({ a: false, b: true, c: false });
    expect(fetchBatch).toHaveBeenCalledTimes(1);
    expect(fetchOne).not.toHaveBeenCalled();
  });

  it('splits very long lists into batches of PRESENCE_BATCH_SIZE', async () => {
    const ids = Array.from({ length: PRESENCE_BATCH_SIZE + 5 }, (_, i) => `u${i}`);
    const fetchBatch = vi.fn(async (part: string[]) => Object.fromEntries(part.map((id) => [id, true])));
    const load = createPresenceLoader({ fetchBatch, fetchOne: vi.fn() });
    const map = await load(ids);
    expect(fetchBatch).toHaveBeenCalledTimes(2);
    expect(Object.keys(map)).toHaveLength(ids.length);
  });

  it('returns {} without any request for an empty list', async () => {
    const fetchBatch = vi.fn();
    const load = createPresenceLoader({ fetchBatch, fetchOne: vi.fn() });
    expect(await load([])).toEqual({});
    expect(fetchBatch).not.toHaveBeenCalled();
  });

  it('omits ids missing from the server reply (keeps previous UI value)', async () => {
    const load = createPresenceLoader({
      fetchBatch: async () => ({ a: true }),
      fetchOne: vi.fn(),
    });
    expect(await load(['a', 'b'])).toEqual({ a: true });
  });

  it('falls back to the old per-id endpoint on an older server, then skips batch for a while', async () => {
    let t = 1_000;
    const fetchBatch = vi.fn(async () => { throw new Error('Not found'); });
    const fetchOne = vi.fn(async (id: string) => {
      if (id === 'bad') throw new Error('offline');
      return id === 'a';
    });
    const load = createPresenceLoader({ fetchBatch, fetchOne, now: () => t });

    expect(await load(['a', 'b', 'bad'])).toEqual({ a: true, b: false });
    expect(fetchBatch).toHaveBeenCalledTimes(1);
    expect(fetchOne).toHaveBeenCalledTimes(3);

    // Within the retry window: straight to legacy, no wasted batch call
    await load(['a']);
    expect(fetchBatch).toHaveBeenCalledTimes(1);

    // After the window the batch endpoint is tried again (server may be updated)
    t += BATCH_RETRY_AFTER_MS;
    await load(['a']);
    expect(fetchBatch).toHaveBeenCalledTimes(2);
  });
});
