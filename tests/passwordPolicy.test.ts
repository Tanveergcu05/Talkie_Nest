import { describe, it, expect } from 'vitest';
import { validatePassword, PASSWORD_POLICY_HINT } from '../server/utils/passwordPolicy.js';

describe('validatePassword', () => {
  it('returns error when password is empty', () => {
    expect(validatePassword('')).toBe('Password is required');
  });

  it('returns error when password is too short', () => {
    expect(validatePassword('ab1')).toBe('Password must be at least 8 characters');
  });

  it('returns error when password is too long', () => {
    const long = `A1${'x'.repeat(71)}`;
    expect(validatePassword(long)).toBe('Password can be at most 72 characters');
  });

  it('allows special characters when letters and numbers are mixed', () => {
    expect(validatePassword('pass@word1')).toBeNull();
  });

  it('returns error when password has only letters', () => {
    expect(validatePassword('abcdefgh')).toBe('Password must mix English letters and numbers');
  });

  it('returns error when password has only digits', () => {
    expect(validatePassword('12345678')).toBe('Password must mix English letters and numbers');
  });

  it('accepts valid 8-character alphanumeric password', () => {
    expect(validatePassword('pass1234')).toBeNull();
  });

  it('accepts a 20-character password with symbols', () => {
    expect(validatePassword('Password1234!@#abc')).toBeNull();
  });

  it('accepts valid mixed password in middle range', () => {
    expect(validatePassword('Talkie99')).toBeNull();
  });

  it('exports PASSWORD_POLICY_HINT constant', () => {
    expect(PASSWORD_POLICY_HINT).toContain('8–72 characters');
  });
});
