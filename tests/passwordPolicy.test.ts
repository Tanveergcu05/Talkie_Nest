import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validatePassword, PASSWORD_POLICY_HINT } from '../server/utils/passwordPolicy.js';

describe('validatePassword', () => {
  it('returns error when password is empty', () => {
    expect(validatePassword('')).toBe('Password is required');
  });

  it('returns error when password is too short', () => {
    expect(validatePassword('ab1')).toBe('Password must be at least 8 characters');
  });

  it('returns error when password is too long', () => {
    expect(validatePassword('abcdefghijklm1')).toBe('Password can be at most 12 characters');
  });

  it('returns error when password has special characters', () => {
    expect(validatePassword('pass@word1')).toBe('Password may only contain English letters and numbers');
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

  it('accepts valid 12-character alphanumeric password', () => {
    expect(validatePassword('password1234')).toBeNull();
  });

  it('accepts valid mixed password in middle range', () => {
    expect(validatePassword('Talkie99')).toBeNull();
  });

  it('exports PASSWORD_POLICY_HINT constant', () => {
    expect(PASSWORD_POLICY_HINT).toContain('8–12 characters');
  });

  it('CI and production smoke scripts use policy-valid passwords', () => {
    const inline = readFileSync('scripts/inline-api-smoke.mjs', 'utf8');
    const prod = readFileSync('scripts/smoke-test-production.mjs', 'utf8');
    expect(inline).not.toMatch(/LaunchGate!/);
    expect(prod).not.toMatch(/SmokeTest!|PayTest!|ChatTest!/);
    expect(inline).toMatch(/Pass\$\{digits\}/);
    expect(prod).toMatch(/Pass\$\{digits\}/);
    expect(validatePassword('Pass1234')).toBeNull();
  });
});
