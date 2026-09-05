import { describe, it, expect } from 'vitest';
import { secureCompareSecret } from '../server/utils/secureCompare.js';

describe('secureCompareSecret', () => {
  const secret = 'ci-admin-key-min-16-chars';

  it('returns true for matching secrets', () => {
    expect(secureCompareSecret(secret, secret)).toBe(true);
  });

  it('returns false for wrong secret', () => {
    expect(secureCompareSecret('wrong-key', secret)).toBe(false);
  });

  it('returns false for different lengths without throwing', () => {
    expect(secureCompareSecret('short', secret)).toBe(false);
    expect(secureCompareSecret(`${secret}-extra`, secret)).toBe(false);
  });

  it('returns false for non-string input', () => {
    expect(secureCompareSecret(undefined, secret)).toBe(false);
    expect(secureCompareSecret(['array'], secret)).toBe(false);
  });
});
