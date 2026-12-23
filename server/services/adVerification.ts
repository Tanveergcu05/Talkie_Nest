import { createPublicKey, createVerify, type KeyObject } from 'crypto';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';

/** https://developers.google.com/admob/android/ssv */
const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
const KEYS_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const KEYS_RETRY_MS = 60 * 1000;

let keys = new Map<string, KeyObject>();
let fetchedAt = 0;
let triedAt = 0;

export function setAdKeysForTests(next: Map<string, KeyObject>): void {
  keys = next;
  fetchedAt = Date.now();
  triedAt = Date.now();
}

async function findKey(keyId: string): Promise<KeyObject | undefined> {
  const fresh = Date.now() - fetchedAt < KEYS_MAX_AGE_MS;
  const known = keys.get(keyId);
  if (known && fresh) return known;
  // Google changes its keys now and then; a made-up key id must not cause a fetch each time.
  if (Date.now() - triedAt < KEYS_RETRY_MS) return fresh ? known : undefined;
  triedAt = Date.now();
  const res = await fetch(KEYS_URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`AdMob keys: HTTP ${res.status}`);
  const body = await res.json() as { keys: { keyId: number | string; pem: string }[] };
  keys = new Map(body.keys.map((k) => [String(k.keyId), createPublicKey(k.pem)]));
  fetchedAt = Date.now();
  return keys.get(keyId);
}

export interface ConfirmedAd { transactionId: string; userId: string | null }

/**
 * Checks Google's signature over the callback's raw query string.
 * Null: not signed by Google. userId null: signed, but not a view that earns coins.
 */
export async function verifyAdCallback(rawQuery: string): Promise<ConfirmedAd | null> {
  const end = rawQuery.indexOf('&signature=');
  if (end < 0) return null;
  const params = new URLSearchParams(rawQuery);
  const signature = Buffer.from(params.get('signature') ?? '', 'base64url');
  const key = await findKey(params.get('key_id') ?? '');
  if (!key) return null;
  // Only what comes before the signature is signed, so read values from that part alone.
  const signed = rawQuery.slice(0, end);
  if (!createVerify('SHA256').update(signed).verify(key, signature)) return null;

  const values = new URLSearchParams(signed);
  const transactionId = values.get('transaction_id') ?? '';
  // Google signs callbacks of every AdMob account, so anyone could point their own ad here.
  const adUnit = (values.get('ad_unit') ?? '').split('/').pop();
  if (!transactionId || adUnit !== env.admobRewardedAdUnit.split('/').pop()) {
    logger.info({ adUnit }, 'Signed ad callback for another ad unit');
    return { transactionId, userId: null };
  }
  return { transactionId, userId: values.get('user_id') };
}
