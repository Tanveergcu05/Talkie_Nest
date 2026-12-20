/**
 * Batch presence helper (report P1-13).
 *
 * Pure logic (no React Native imports) so it can be unit-tested with vitest.
 * Newer servers expose POST /api/match/presence; older servers only
 * have GET /api/match/user-status/:id. We try the batch endpoint first and, if
 * it fails, fall back to per-id calls and skip the batch attempt for a while so
 * an old server does not get double traffic on every refresh.
 */

export const PRESENCE_BATCH_SIZE = 100;
export const BATCH_RETRY_AFTER_MS = 10 * 60 * 1000;
/** Max parallel legacy calls — keeps low-end phones and the server calm. */
export const LEGACY_CONCURRENCY = 4;

export type BatchFetcher = (ids: string[]) => Promise<Record<string, boolean>>;
export type SingleFetcher = (id: string) => Promise<boolean>;

export interface PresenceDeps {
  fetchBatch: BatchFetcher;
  fetchOne: SingleFetcher;
  now?: () => number;
}

export function uniqueIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const id of ids) {
    if (typeof id === 'string' && id.trim()) seen.add(id.trim());
  }
  return [...seen];
}

export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function legacyLookup(ids: string[], fetchOne: SingleFetcher): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const id = ids[next++];
      try {
        out[id] = await fetchOne(id);
      } catch {
        // Unknown — leave out so the caller keeps the previous value.
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(LEGACY_CONCURRENCY, ids.length) }, worker));
  return out;
}

/**
 * Create a presence loader. Returns only ids whose status is known; ids that
 * failed are omitted so the UI keeps their previous online/offline value.
 */
export function createPresenceLoader(deps: PresenceDeps) {
  const now = deps.now ?? Date.now;
  let batchDisabledUntil = 0;

  return async function loadPresence(ids: readonly string[]): Promise<Record<string, boolean>> {
    const list = uniqueIds(ids);
    if (list.length === 0) return {};

    if (now() >= batchDisabledUntil) {
      try {
        const out: Record<string, boolean> = {};
        for (const part of chunk(list, PRESENCE_BATCH_SIZE)) {
          const map = await deps.fetchBatch(part);
          for (const id of part) {
            if (typeof map?.[id] === 'boolean') out[id] = map[id];
          }
        }
        return out;
      } catch {
        batchDisabledUntil = now() + BATCH_RETRY_AFTER_MS;
      }
    }
    return legacyLookup(list, deps.fetchOne);
  };
}
