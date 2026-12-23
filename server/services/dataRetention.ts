import { logger } from '../logging/logger.js';
import { sanitizeError } from '../logging/sanitize.js';
import { query } from '../db/pool.js';
import { useMemoryStore } from '../store/memory.js';
import { sealStoredVerificationPictures } from './verificationService.js';

/** The privacy policy promises this number. */
export const REPORT_EVIDENCE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function deleteOldData(): Promise<void> {
  if (useMemoryStore) return;
  await query(
    `UPDATE reports SET evidence = NULL
     WHERE evidence IS NOT NULL AND created_at < NOW() - make_interval(days => $1)`,
    [REPORT_EVIDENCE_DAYS],
  );
  await query(`DELETE FROM verification_otps WHERE expires_at < NOW()`);
}

/** Runs now and once a day. A failure is logged and never stops the server. */
export function startDataRetention(): void {
  const run = (job: () => Promise<unknown>) => {
    job().catch((err) => logger.error({ err: sanitizeError(err) }, 'Data retention job failed'));
  };
  run(sealStoredVerificationPictures);
  run(deleteOldData);
  setInterval(() => run(deleteOldData), DAY_MS).unref();
}
