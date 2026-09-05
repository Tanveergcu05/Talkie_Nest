import { timingSafeEqual, createHash } from 'crypto';

/**
 * Constant-time string comparison for API keys and other shared secrets.
 * Uses SHA-256 so length differences do not short-circuit via timingSafeEqual.
 */
export function secureCompareSecret(provided: unknown, expected: string): boolean {
  if (typeof provided !== 'string' || !expected) return false;

  const providedHash = createHash('sha256').update(provided, 'utf8').digest();
  const expectedHash = createHash('sha256').update(expected, 'utf8').digest();
  return timingSafeEqual(providedHash, expectedHash);
}
