import { createCipheriv, hkdfSync, randomBytes } from 'crypto';
import type { FileHandle } from 'fs/promises';
import { Transform } from 'stream';
import { env } from '../config/env.js';

/** Starts every encrypted file. No photo, video or voice note begins like this. */
const MAGIC = Buffer.from('TNENC\x00\x01\n', 'latin1');
const BLOCK = 16;
const HEADER_BYTES = MAGIC.length + BLOCK;

const key = Buffer.from(
  hkdfSync('sha256', env.documentEncryptionKey || env.jwtSecret, 'talkienest', 'media-files', 32),
);

/** AES-256-CTR, because a video player asks for parts out of the middle. */
function cipherAt(iv: Buffer, block: number) {
  const counter = (BigInt(`0x${iv.toString('hex')}`) + BigInt(block)) & ((1n << 128n) - 1n);
  return createCipheriv('aes-256-ctr', key, Buffer.from(counter.toString(16).padStart(32, '0'), 'hex'));
}

/** Encrypts what flows through, with the header in front. */
export function encryptFile(): Transform {
  const iv = randomBytes(BLOCK);
  const cipher = cipherAt(iv, 0);
  let started = false;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      if (!started) this.push(Buffer.concat([MAGIC, iv]));
      started = true;
      done(null, cipher.update(chunk));
    },
  });
}

/** The nonce of an encrypted file, or null for a file from before files were encrypted. */
export async function readFileIv(file: FileHandle): Promise<Buffer | null> {
  const { buffer, bytesRead } = await file.read(Buffer.alloc(HEADER_BYTES), 0, HEADER_BYTES, 0);
  return bytesRead === HEADER_BYTES && buffer.subarray(0, MAGIC.length).equals(MAGIC)
    ? buffer.subarray(MAGIC.length)
    : null;
}

export const plainSize = (sizeOnDisk: number, iv: Buffer | null): number => sizeOnDisk - (iv ? HEADER_BYTES : 0);

/** Bytes start..end (inclusive) of the original file. Closes the file when done. */
export async function* readPlain(file: FileHandle, iv: Buffer | null, start: number, end: number): AsyncGenerator<Buffer> {
  try {
    const firstBlock = Math.floor(start / BLOCK);
    let skip = iv ? start - firstBlock * BLOCK : 0;
    let position = iv ? HEADER_BYTES + firstBlock * BLOCK : start;
    let left = end - start + 1 + skip;
    const decipher = iv ? cipherAt(iv, firstBlock) : null;
    while (left > 0) {
      const { buffer, bytesRead } = await file.read(Buffer.allocUnsafe(Math.min(64 * 1024, left)), 0, undefined, position);
      if (!bytesRead) throw new Error('Media file is shorter than expected');
      const raw = buffer.subarray(0, bytesRead);
      const plain = decipher ? decipher.update(raw) : raw;
      yield plain.subarray(skip);
      skip = 0;
      position += bytesRead;
      left -= bytesRead;
    }
  } finally {
    await file.close();
  }
}
