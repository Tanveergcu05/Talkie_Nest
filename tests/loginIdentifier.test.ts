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
  it('lets both users with the same display name log in with their own password', async () => {
    const older = register('SameNameAli', 'olderPass1');
    const newer = register('SameNameAli', 'newerPass2');
    expect((await loginUser('SameNameAli', 'olderPass1')).user.id).toBe(older.id);
    expect((await loginUser('SameNameAli', 'newerPass2')).user.id).toBe(newer.id);
  });

  it('accepts the Talkie ID, case-insensitively', async () => {
    const u = register('IdLoginUser', 'idLogin123');
    expect((await loginUser(u.user_id, 'idLogin123')).user.id).toBe(u.id);
    expect((await loginUser(u.user_id.toLowerCase(), 'idLogin123')).user.id).toBe(u.id);
  });

  it('rejects a wrong password and an unknown identifier', async () => {
    register('WrongPassUser', 'rightPass1');
    await expect(loginUser('WrongPassUser', 'wrongPass1')).rejects.toThrow(INVALID_CREDENTIALS);
    await expect(loginUser('NobodyHere-xyz', 'whatever1')).rejects.toThrow(INVALID_CREDENTIALS);
  });
});
