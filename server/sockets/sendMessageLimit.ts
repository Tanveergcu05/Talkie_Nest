import {
  SEND_MESSAGE_BUCKET_CAPACITY,
  SEND_MESSAGE_REFILL_MS,
} from '../constants/chatLimits.js';

type Bucket = { tokens: number; lastRefill: number };

const buckets = new Map<string, Bucket>();

export function resetSendMessageLimitsForTests(): void {
  buckets.clear();
}

export function dropSendMessageBucket(socketId: string): void {
  buckets.delete(socketId);
}

/** Token bucket: burst `CAPACITY`, then ~1 message per `REFILL_MS`. */
export function takeSendMessageToken(socketId: string, now = Date.now()): boolean {
  let bucket = buckets.get(socketId);
  if (!bucket) {
    bucket = { tokens: SEND_MESSAGE_BUCKET_CAPACITY, lastRefill: now };
    buckets.set(socketId, bucket);
  }

  const elapsed = Math.max(0, now - bucket.lastRefill);
  if (elapsed > 0) {
    bucket.tokens = Math.min(
      SEND_MESSAGE_BUCKET_CAPACITY,
      bucket.tokens + elapsed / SEND_MESSAGE_REFILL_MS,
    );
    bucket.lastRefill = now;
  }

  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}
