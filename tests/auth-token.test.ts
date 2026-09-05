import { describe, it, expect } from 'vitest';
import { signToken, verifyToken } from '../server/middleware/auth.js';

describe('JWT auth tokens', () => {
  const payload = { id: 'uuid-1', userId: 'TN-00001-M', displayName: 'Test User' };

  it('signToken creates a verifiable token', () => {
    const token = signToken(payload);
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);
  });

  it('verifyToken returns null for invalid token', () => {
    expect(verifyToken('not.a.jwt')).toBeNull();
  });

  it('verifyToken returns null for empty, truncated, and tampered tokens', () => {
    expect(verifyToken('')).toBeNull();
    expect(verifyToken('abc')).toBeNull();
    const token = signToken(payload);
    const parts = token.split('.');
    expect(verifyToken(parts[0])).toBeNull();
    expect(verifyToken(`${parts[0]}.${parts[1]}.deadbeef`)).toBeNull();
  });

  it('verifyToken preserves user payload fields', () => {
    const token = signToken(payload);
    const decoded = verifyToken(token);
    expect(decoded).toMatchObject(payload);
  });
});
