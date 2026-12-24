import { IS_STORE_BUILD } from '../constants/links';

const startedAt = Date.now();

/** Writes how long the start took so far to the phone's log. Test builds only. */
export function bootMark(step: string): void {
  if (!IS_STORE_BUILD) console.log(`[boot] ${step}: ${Date.now() - startedAt} ms`);
}
