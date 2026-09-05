import { describe, it, expect } from 'vitest';
import {
  talkieIdLookupKeys,
  validateTalkieId,
  formatSequentialUserId,
  generateUserId,
  getGenderSuffix,
} from '../server/utils/ids.js';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';

describe('talkieIdLookupKeys', () => {
  it('returns empty list for blank input', () => {
    expect(talkieIdLookupKeys('')).toEqual([]);
    expect(talkieIdLookupKeys('   ')).toEqual([]);
  });

  it('adds gender suffix variants when the id has none', () => {
    expect(talkieIdLookupKeys('TN-00042')).toEqual([
      'TN-00042',
      'TN-00042-M',
      'TN-00042-F',
      'TN-00042-N',
    ]);
  });

  it('also looks up the unsuffixed id when a suffix is present', () => {
    expect(talkieIdLookupKeys('tn-00042-m')).toEqual(['TN-00042-M', 'TN-00042']);
  });

  it('dedupes and uppercases mixed-case custom ids', () => {
    const keys = talkieIdLookupKeys('Cool_User');
    expect(keys[0]).toBe('COOL_USER');
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('validateTalkieId boundaries', () => {
  it('accepts 3 and 32 character ids', () => {
    expect(validateTalkieId('abc')).toBeNull();
    expect(validateTalkieId('a'.repeat(32))).toBeNull();
  });

  it('rejects 33 characters and unicode/special characters', () => {
    expect(validateTalkieId('a'.repeat(33))).toMatch(/at most 32/);
    expect(validateTalkieId('你好世界')).toMatch(/English letters/);
    expect(validateTalkieId('user name')).toMatch(/English letters/);
  });
});

describe('id helpers', () => {
  it('pads large sequential ids without dropping the gender suffix', () => {
    expect(formatSequentialUserId(99999, 'Non-binary')).toBe('TN-99999-N');
    expect(formatSequentialUserId(0, 'Female')).toBe('TN-00000-F');
  });

  it('generateUserId returns a Talkie-shaped id', () => {
    const id = generateUserId('Male');
    expect(id).toMatch(/^TN-\d{5}-M$/);
    expect(generateUserId('Male')).not.toBe(generateUserId('Female'));
  });

  it('getGenderSuffix matches genderToSuffix letters', () => {
    expect(getGenderSuffix('Male')).toBe('M');
    expect(getGenderSuffix('Girl')).toBe('N');
  });

  it('findByTalkieId matches unsuffixed sequential ids', () => {
    const u = memoryStore.register({
      fullName: 'Lookup Me',
      age: 22,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    expect(memoryStore.findByTalkieId(u.user_id)?.id).toBe(u.id);
    const unsuffixed = u.user_id.replace(/-[MFN]$/, '');
    expect(memoryStore.findByTalkieId(unsuffixed)?.id).toBe(u.id);
    expect(memoryStore.findByTalkieId('')).toBeNull();
    expect(memoryStore.findByTalkieId('no-such-id')).toBeNull();
  });
});
