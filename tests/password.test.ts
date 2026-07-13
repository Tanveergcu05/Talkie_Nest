import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword } from '../server/utils/password.js';

describe('password hashing', () => {
  it('hashes password with salt:hash format', () => {
    const stored = hashPassword('secret12');
    expect(stored).toMatch(/^[a-f0-9]{32}:[a-f0-9]{128}$/);
  });

  it('verifies correct password', () => {
    const stored = hashPassword('myPass99');
    expect(verifyPassword('myPass99', stored)).toBe(true);
  });

  it('rejects wrong password', () => {
    const stored = hashPassword('correct1');
    expect(verifyPassword('wrong123', stored)).toBe(false);
  });

  it('rejects malformed stored hash', () => {
    expect(verifyPassword('anypass1', 'not-a-valid-hash')).toBe(false);
  });
});
