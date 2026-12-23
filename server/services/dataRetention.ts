import { logger } from '../logging/logger.js';
import { sanitizeError } from '../logging/sanitize.js';
import { query } from '../db/pool.js';
import { useMemoryStore } from '../store/memory.js';
import { deleteReleasedMedia, deleteUnfinishedUploads, encryptStoredFiles, moveStoredMediaToFiles } from './mediaStorage.js';
import { sealStoredMessages } from './chatEncryption.js';
import { sealStoredVerificationPictures } from './verificationService.js';

/** The privacy policy promises this number. */
export const REPORT_EVIDENCE_DAYS = 90;
const MEDIA_CLEANUP_MS = 60 * 1000;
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

/** Moves old data once, then deletes: files every minute, the rest once a day. A failure is logged and never stops the server. */
export function startDataRetention(): void {
  const run = (job: () => Promise<unknown>) => {
    job().catch((err) => logger.error({ err: sanitizeError(err) }, 'Data retention job failed'));
  };
  run(sealStoredVerificationPictures);
  run(sealStoredMessages);
  run(async () => {
    await moveStoredMediaToFiles();
    await encryptStoredFiles();
  });
  run(deleteUnfinishedUploads);
  run(deleteOldData);
  setInterval(() => run(deleteReleasedMedia), MEDIA_CLEANUP_MS).unref();
  setInterval(() => run(deleteOldData), DAY_MS).unref();
}
