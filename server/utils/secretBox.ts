import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'crypto';
import { env } from '../config/env.js';

const PREFIX = 'enc:v1:';
const IV_BYTES = 12;
const TAG_BYTES = 16;

const key = Buffer.from(
  hkdfSync('sha256', env.documentEncryptionKey || env.jwtSecret, 'talkienest', 'private-documents', 32),
);

export const isSealed = (value: string): boolean => value.startsWith(PREFIX);

/** AES-256-GCM. The context (such as the owner's id) must be the same when opening. */
export function seal(plain: string, context: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

/** Null when the value was sealed with another key or context, or was changed. */
export function open(sealed: string, context: string): string | null {
  if (!isSealed(sealed)) return null;
  try {
    const raw = Buffer.from(sealed.slice(PREFIX.length), 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES })
      .setAAD(Buffer.from(context));
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([
      decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return null;
  }
}
