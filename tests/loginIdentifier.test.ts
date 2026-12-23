import { describe, it, expect, beforeAll } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore, setUseMemoryStoreForTests } from '../server/store/memory.js';
import { loginUser } from '../server/services/authService.js';
import { INVALID_CREDENTIALS } from '../server/constants/account.js';

beforeAll(() => {
  setUseMemoryStoreForTests(true);
});

function register(fullName: string, password: string) {
  return memoryStore.register({
    fullName,
    age: 24,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: hashPassword(password),
  });
}

describe('login identifier', () => {
  it('does not accept the display name', async () => {
    register('SameNameAli', 'olderPass1');
    await expect(loginUser('SameNameAli', 'olderPass1')).rejects.toThrow(INVALID_CREDENTIALS);
  });

  it('accepts the verified phone number in every spelling, and the password picks the account', async () => {
    const [first, second] = [register('PhoneOne', 'phoneOne11'), register('PhoneTwo', 'phoneTwo22')];
    for (const u of [first, second]) {
      u.verification_phone = '+923009876543';
      u.verification_phone_verified_at = new Date().toISOString();
    }
    for (const phone of ['03009876543', '+92 300 9876543', '3009876543']) {
      expect((await loginUser(phone, 'phoneOne11')).user.id).toBe(first.id);
      expect((await loginUser(phone, 'phoneTwo22')).user.id).toBe(second.id);
    }
  });

  it('refuses a phone number that was never verified', async () => {
    register('NoPhone', 'noPhone123').verification_phone = '+923007654321';
    await expect(loginUser('03007654321', 'noPhone123')).rejects.toThrow(INVALID_CREDENTIALS);
  });

  it('accepts the Talkie ID, case-insensitively', async () => {
    const u = register('IdLoginUser', 'idLogin123');
    expect((await loginUser(u.user_id, 'idLogin123')).user.id).toBe(u.id);
    expect((await loginUser(`@${u.user_id.toLowerCase()}`, 'idLogin123')).user.id).toBe(u.id);
  });

  it('rejects a wrong password and an unknown identifier', async () => {
    const u = register('WrongPassUser', 'rightPass1');
    await expect(loginUser(u.user_id, 'wrongPass1')).rejects.toThrow(INVALID_CREDENTIALS);
    await expect(loginUser('NobodyHere-xyz', 'whatever1')).rejects.toThrow(INVALID_CREDENTIALS);
  });
});
