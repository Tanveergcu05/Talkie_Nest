import { describe, it, expect } from 'vitest';
import {
  sanitizeTalkieIdInput,
  validateTalkieId,
  suggestTalkieIds,
} from '../mobile/src/utils/talkieIdPolicy.ts';
import {
  validatePassword,
  sanitizePasswordInput,
} from '../mobile/src/utils/passwordPolicy.ts';
import { formatTimer, getGenderLetter, getGenderSuffix } from '../mobile/src/utils/matchUtils.ts';
import { toUserMessage, USER_ERROR } from '../mobile/src/utils/userFacingError.ts';

describe('mobile Talkie ID policy', () => {
  it('strips illegal characters and caps length at 32', () => {
    expect(sanitizeTalkieIdInput('Cool User!')).toBe('CoolUser');
    expect(sanitizeTalkieIdInput(`x${'y'.repeat(40)}`)).toHaveLength(32);
  });

  it('validates empty, short, long, and special-character ids', () => {
    expect(validateTalkieId('')).toMatch(/enter your Talkie ID/i);
    expect(validateTalkieId('ab')).toMatch(/at least 3/);
    expect(validateTalkieId('a'.repeat(33))).toMatch(/at most 32/);
    expect(validateTalkieId('ok_id-1')).toBeNull();
  });

  it('suggests up to 3 stable ids from a display name', () => {
    const a = suggestTalkieIds('Ali Khan');
    const b = suggestTalkieIds('Ali Khan');
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
    expect(a.length).toBeLessThanOrEqual(3);
    for (const id of a) expect(validateTalkieId(id)).toBeNull();
  });

  it('returns no suggestions for empty or punctuation-only names', () => {
    expect(suggestTalkieIds('')).toEqual([]);
    expect(suggestTalkieIds('   ')).toEqual([]);
    expect(suggestTalkieIds('@@@')).toEqual([]);
  });
});

describe('mobile password policy', () => {
  it('clips paste length and still validates mix of letters and digits', () => {
    const clipped = sanitizePasswordInput(`A1${'x'.repeat(200)}`);
    expect(clipped).toHaveLength(72);
    expect(validatePassword('')).toMatch(/enter a password/i);
    expect(validatePassword('short')).toMatch(/at least 8/);
    expect(validatePassword('abcdefgh')).toMatch(/letters and numbers/i);
    expect(validatePassword('Passw0rd!')).toBeNull();
  });
});

describe('match helpers', () => {
  it('formats the 90s chat timer including zero and hour-long values', () => {
    expect(formatTimer(0)).toBe('00:00');
    expect(formatTimer(5)).toBe('00:05');
    expect(formatTimer(90)).toBe('01:30');
    expect(formatTimer(3600)).toBe('60:00');
  });

  it('maps gender words to M/F/N including boy/girl aliases', () => {
    expect(getGenderLetter('Male')).toBe('M');
    expect(getGenderLetter('boy')).toBe('M');
    expect(getGenderLetter('Girl')).toBe('F');
    expect(getGenderSuffix(null)).toBe('N');
    expect(getGenderLetter(undefined)).toBe('N');
  });
});

describe('toUserMessage', () => {
  it('keeps short human API errors', () => {
    expect(toUserMessage(new Error('Not enough coins'))).toBe('Not enough coins');
  });

  it('maps connection failures and empty errors to safe copy', () => {
    expect(toUserMessage(new Error('network request failed'))).toBe(USER_ERROR.connection);
    expect(toUserMessage(new Error('ECONNREFUSED'))).toBe(USER_ERROR.connection);
    expect(toUserMessage('')).toBe(USER_ERROR.generic);
    expect(toUserMessage(null)).toBe(USER_ERROR.generic);
  });

  it('hides technical and oversized messages', () => {
    expect(toUserMessage(new Error('Internal Server Error'))).toBe(USER_ERROR.generic);
    expect(toUserMessage(new Error('http://127.0.0.1:3000 failed'))).toBe(USER_ERROR.generic);
    expect(toUserMessage('x'.repeat(200))).toBe(USER_ERROR.generic);
    expect(toUserMessage(new Error('Error: at Foo (file.ts:1)'))).toBe(USER_ERROR.generic);
  });
});
