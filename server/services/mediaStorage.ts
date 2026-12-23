import { randomBytes } from 'crypto';
import { createWriteStream } from 'fs';
import { mkdir, open, readdir, rename, stat, unlink } from 'fs/promises';
import path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { logger } from '../logging/logger.js';
import { sanitizeError } from '../logging/sanitize.js';
import { encryptFile, plainSize, readFileIv, readPlain } from '../utils/fileCipher.js';
import { useMemoryStore } from '../store/memory.js';
import type { MediaKind } from '../utils/mediaValidation.js';

/** An uploaded file that no message uses by then is removed. */
const UNUSED_HOURS = 1;
const MAX_BYTES: Record<MediaKind, number> = {
  image: 4 * 1024 * 1024,
  // 30 seconds from a phone camera
  video: 60 * 1024 * 1024,
  audio: 5 * 1024 * 1024,
};
const UNFINISHED = '.part';

const NAME = /^[a-f0-9]{48}\.[a-z0-9]{3,4}$/;
const root = path.resolve(env.mediaDir);
export const mediaPath = (name: string): string => path.join(root, name);

type FileType = { kind: MediaKind; ext: string; contentType: string };

/** Goes by the content: the type a client claims proves nothing. */
export function detectFileType(data: Buffer, wanted?: MediaKind): FileType | null {
  const ascii = (from: number, to: number) => data.toString('latin1', from, to);
  const found = (kind: MediaKind, ext: string, contentType: string): FileType => ({ kind, ext, contentType });
  if (data.length < 4) return null;
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return found('image', 'jpg', 'image/jpeg');
  if (ascii(0, 4) === '\x89PNG') return found('image', 'png', 'image/png');
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return found('image', 'webp', 'image/webp');
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return found('audio', 'wav', 'audio/wav');
  if (ascii(4, 8) === 'ftyp') {
    // Voice notes and videos share this container.
    if (wanted === 'audio' || ascii(8, 11) === 'M4A') return found('audio', 'm4a', 'audio/mp4');
    return ascii(8, 12) === 'qt  ' ? found('video', 'mov', 'video/quicktime') : found('video', 'mp4', 'video/mp4');
  }
  if (data.readUInt32BE(0) === 0x1a45dfa3) {
    return wanted === 'audio' ? found('audio', 'webm', 'audio/webm') : found('video', 'webm', 'video/webm');
  }
  if (ascii(0, 4) === 'OggS') return found('audio', 'ogg', 'audio/ogg');
  if (ascii(0, 3) === 'ID3') return found('audio', 'mp3', 'audio/mpeg');
  if (data[0] === 0xff && (data[1] & 0xf6) === 0xf0) return found('audio', 'aac', 'audio/aac');
  if (data[0] === 0xff && (data[1] & 0xe0) === 0xe0) return found('audio', 'mp3', 'audio/mpeg');
  return null;
}

/** Fails as soon as too much has arrived, so that a huge upload never fills the disk. */
async function* limited(source: AsyncIterable<Buffer>, max: number, count: { bytes: number; start: Buffer }) {
  for await (const chunk of source) {
    if (count.start.length < 16) count.start = Buffer.concat([count.start, chunk.subarray(0, 16)]);
    count.bytes += chunk.length;
    if (count.bytes > max) throw new Error('Media too large');
    yield chunk;
  }
}

/** Saves a file that is not in use yet. The long random name is what keeps it private. */
export async function saveUpload(ownerId: string, source: Buffer | Readable, wanted: MediaKind): Promise<string> {
  const id = randomBytes(24).toString('hex');
  const part = mediaPath(id + UNFINISHED);
  const count = { bytes: 0, start: Buffer.alloc(0) };
  await mkdir(root, { recursive: true });
  try {
    await pipeline(
      limited(Buffer.isBuffer(source) ? Readable.from([source]) : source, MAX_BYTES[wanted], count),
      encryptFile(),
      createWriteStream(part, { mode: 0o600 }),
    );
    const type = detectFileType(count.start, wanted);
    if (type?.kind !== wanted) throw new Error(`Invalid ${wanted} file`);

    const name = `${id}.${type.ext}`;
    // The row comes first: a crash in between then leaves a row to clean up, not a lost file.
    await query(
      `INSERT INTO media_files (name, owner_id, content_type, bytes, delete_at)
       VALUES ($1, $2, $3, $4, NOW() + make_interval(hours => $5))`,
      [name, ownerId, type.contentType, count.bytes, UNUSED_HOURS],
    );
    await rename(part, mediaPath(name));
    return `/media/${name}`;
  } catch (err) {
    await unlink(part).catch(() => {});
    throw err;
  }
}

/** Uploads that were cut off because the server stopped. */
export async function deleteUnfinishedUploads(): Promise<void> {
  if (useMemoryStore) return;
  for (const name of await readdir(root).catch(() => [])) {
    if (!name.endsWith(UNFINISHED)) continue;
    const { mtimeMs } = await stat(mediaPath(name));
    if (Date.now() - mtimeMs > UNUSED_HOURS * 3_600_000) await unlink(mediaPath(name));
  }
}

export async function saveDataUri(ownerId: string, uri: string, wanted: MediaKind): Promise<string> {
  // Memory mode is for tests and quick local runs, and has no files.
  if (useMemoryStore) return uri;
  return saveUpload(ownerId, Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64'), wanted);
}

/** Marks an own, unused upload as used. False: not theirs, already used, or gone. */
export async function claimUpload(ownerId: string, ref: string, wanted: MediaKind): Promise<boolean> {
  const result = await query<{ content_type: string }>(
    `UPDATE media_files SET delete_at = NULL
     WHERE name = $1 AND owner_id = $2 AND delete_at > NOW() AND content_type LIKE $3
     RETURNING content_type`,
    [ref.replace(/^\/media\//, ''), ownerId, `${wanted}/%`],
  );
  return result.rows.length > 0;
}

export async function releaseMedia(ref: string): Promise<void> {
  if (ref.startsWith('/media/')) await query('SELECT release_media($1)', [ref]);
}

export async function findMedia(name: string): Promise<{ path: string; contentType: string } | null> {
  if (!NAME.test(name) || useMemoryStore) return null;
  const result = await query<{ content_type: string }>(
    'SELECT content_type FROM media_files WHERE name = $1 AND (delete_at IS NULL OR delete_at > NOW())',
    [name],
  );
  return result.rows[0] ? { path: mediaPath(name), contentType: result.rows[0].content_type } : null;
}

/** An opened file, decrypted while reading. Call read once: it also closes the file. */
export async function openMedia(file: string): Promise<{
  size: number;
  read: (start: number, end: number) => AsyncGenerator<Buffer>;
  close: () => Promise<void>;
}> {
  const handle = await open(file, 'r');
  try {
    const iv = await readFileIv(handle);
    const size = plainSize((await handle.stat()).size, iv);
    return { size, read: (start, end) => readPlain(handle, iv, start, end), close: () => handle.close() };
  } catch (err) {
    await handle.close();
    throw err;
  }
}

/** Run at startup: encrypts files that older versions stored in the open. */
export async function encryptStoredFiles(): Promise<number> {
  if (useMemoryStore) return 0;
  let encrypted = 0;
  for (const name of await readdir(root).catch(() => [])) {
    if (!NAME.test(name)) continue;
    // Another server may be encrypting the same file: each writes its own copy, and either is complete.
    const part = mediaPath(randomBytes(24).toString('hex') + UNFINISHED);
    try {
      const handle = await open(mediaPath(name), 'r');
      const iv = await readFileIv(handle);
      if (iv) {
        await handle.close();
        continue;
      }
      const { size } = await handle.stat();
      await pipeline(readPlain(handle, null, 0, size - 1), encryptFile(), createWriteStream(part, { mode: 0o600 }));
      // Fails when the file was removed meanwhile, so that it does not come back.
      await stat(mediaPath(name));
      await rename(part, mediaPath(name));
      encrypted += 1;
    } catch (err) {
      await unlink(part).catch(() => {});
      logger.warn({ err: sanitizeError(err) }, 'Old media file could not be encrypted');
    }
  }
  return encrypted;
}

/** For places that need the picture itself, such as the evidence of a report. */
export async function readAsDataUri(ref: string): Promise<string | null> {
  if (ref.startsWith('data:')) return ref;
  const file = await findMedia(ref.replace(/^\/media\//, ''));
  if (!file) return null;
  try {
    const { size, read } = await openMedia(file.path);
    const parts: Buffer[] = [];
    for await (const part of read(0, size - 1)) parts.push(part);
    return `data:${file.contentType};base64,${Buffer.concat(parts).toString('base64')}`;
  } catch {
    return null;
  }
}

/** Removes files nobody uses any more. */
export async function deleteReleasedMedia(): Promise<number> {
  if (useMemoryStore) return 0;
  const { rows } = await query<{ name: string }>(
    'SELECT name FROM media_files WHERE delete_at <= NOW() LIMIT 500',
  );
  for (const { name } of rows) {
    await unlink(mediaPath(name)).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
    await query('DELETE FROM media_files WHERE name = $1 AND delete_at <= NOW()', [name]);
  }
  return rows.length;
}

/** Run at startup: moves pictures that older versions kept inside the database into files. */
export async function moveStoredMediaToFiles(): Promise<number> {
  if (useMemoryStore) return 0;
  let moved = 0;
  const move = async (table: 'messages' | 'users', id: string) => {
    const [column, owner] = table === 'messages' ? ['body', 'sender_id'] : ['avatar_uri', 'id'];
    const { rows } = await query<{ value: string; owner: string | null; kind: string }>(
      `SELECT ${column} AS value, ${owner} AS owner, ${table === 'messages' ? 'content_type' : "'image'"} AS kind
       FROM ${table} WHERE id = $1 AND ${column} LIKE 'data:%'`,
      [id],
    );
    if (!rows[0]?.owner) return;
    const { value, owner: ownerId, kind } = rows[0];
    try {
      const ref = await saveDataUri(ownerId, value, kind as MediaKind);
      if (!await claimUpload(ownerId, ref, kind as MediaKind)) return;
      const updated = await query(`UPDATE ${table} SET ${column} = $2 WHERE id = $1 AND ${column} = $3`, [id, ref, value]);
      if (updated.rowCount) moved += 1;
      else await releaseMedia(ref);
    } catch (err) {
      logger.warn({ err: sanitizeError(err), table }, 'Old picture could not be moved to a file');
    }
  };
  const ids = async (sql: string) => (await query<{ id: string }>(sql)).rows.map((r) => r.id);
  for (const id of await ids(`SELECT id FROM users WHERE avatar_uri LIKE 'data:%'`)) await move('users', id);
  for (const id of await ids(
    `SELECT id FROM messages WHERE content_type IN ('image', 'video', 'audio') AND body LIKE 'data:%'`,
  )) await move('messages', id);
  return moved;
}
