import { describe, expect, it } from 'vitest';
import {
  validateDisplayName,
  validateRegisterAge,
  validateInterests,
  validateCoinLoadAmount,
  isWholeNumber,
  MAX_CHAT_TEXT,
  MIN_GIFT_AMOUNT,
} from '../../server/utils/validation.js';
import { validatePassword } from '../../server/utils/passwordPolicy.js';

describe('break: validation helpers', () => {
  it('display names: empty, whitespace, too long, unicode, emoji', () => {
    expect(() => validateDisplayName('')).toThrow(/required/i);
    expect(() => validateDisplayName('   ')).toThrow(/required/i);
    expect(() => validateDisplayName(null)).toThrow(/required/i);
    expect(() => validateDisplayName('x'.repeat(101))).toThrow(/100/);
    expect(validateDisplayName('  李明 🐣  ')).toBe('李明 🐣');
  });

  it('register age: missing, underage, non-integer', () => {
    expect(() => validateRegisterAge(undefined)).toThrow(/18/);
    expect(() => validateRegisterAge(0)).toThrow(/18/);
    expect(() => validateRegisterAge(17)).toThrow(/18/);
    expect(() => validateRegisterAge(18.2)).toThrow(/18/);
    expect(validateRegisterAge(18)).toBe(18);
    expect(validateRegisterAge(120)).toBe(120);
  });

  it('interests: required, overflow, huge tags', () => {
    expect(() => validateInterests(undefined, true)).toThrow(/interest/i);
    expect(() => validateInterests(['a', 'b', 'c', 'd', 'e', 'f'], true)).toThrow(/5/);
    expect(() => validateInterests(['x'.repeat(41)], true)).toThrow(/40/);
    expect(validateInterests(['  Music  ', ''], true)).toEqual(['Music']);
  });

  it('passwords reject non-strings and policy violations', () => {
    expect(validatePassword(null)).toMatch(/required/i);
    expect(validatePassword({ pw: 'Pass1234' })).toMatch(/required/i);
    expect(validatePassword('密码密码1234')).toMatch(/English/i);
    expect(validatePassword('Pass1234')).toBeNull();
  });

  it('coin amounts and gift/message constants stay strict', () => {
    expect(validateCoinLoadAmount(Number.NaN).ok).toBe(false);
    expect(validateCoinLoadAmount(Number.POSITIVE_INFINITY).ok).toBe(false);
    expect(isWholeNumber(50, MIN_GIFT_AMOUNT)).toBe(true);
    expect(isWholeNumber(Number.NaN, MIN_GIFT_AMOUNT)).toBe(false);
    expect(isWholeNumber(50.5, MIN_GIFT_AMOUNT)).toBe(false);
    expect(MAX_CHAT_TEXT).toBe(2000);
  });
});
