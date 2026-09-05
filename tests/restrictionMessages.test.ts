import { describe, it, expect } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import {
  messageForRestriction,
  ACCOUNT_RESTRICTED_REPORTS_MESSAGE,
  ACCOUNT_RESTRICTED_ADMIN_MESSAGE,
  isUserFlagged,
  restrictUser,
  clearRestriction,
} from '../server/services/accountService.js';

describe('messageForRestriction', () => {
  it('uses the 24-hour report copy for report source', () => {
    expect(messageForRestriction('reports', false)).toBe(ACCOUNT_RESTRICTED_REPORTS_MESSAGE);
  });

  it('uses the 24-hour copy when a timed ban is present even for admin', () => {
    expect(messageForRestriction('admin', true)).toBe(ACCOUNT_RESTRICTED_REPORTS_MESSAGE);
  });

  it('uses the admin copy for unrestricted-duration admin bans', () => {
    expect(messageForRestriction('admin', false)).toBe(ACCOUNT_RESTRICTED_ADMIN_MESSAGE);
  });
});

describe('memory restriction lifecycle', () => {
  function user(name: string) {
    return memoryStore.register({
      fullName: name,
      age: 22,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
  }

  it('restrictUser flags an existing user and clearRestriction lifts it', async () => {
    const u = user('Flag Me');
    expect(await restrictUser(u.id, { source: 'admin' })).toBe(true);
    expect(await isUserFlagged(u.id)).toBe(true);
    expect(await clearRestriction(u.id)).toBe(true);
    expect(await isUserFlagged(u.id)).toBe(false);
  });

  it('restrictUser returns false for a missing user', async () => {
    expect(await restrictUser('missing-id', { source: 'reports', durationHours: 24 })).toBe(false);
  });

  it('expired timed bans auto-clear on isFlagged', async () => {
    const u = user('Expired Ban');
    const past = new Date(Date.now() - 1000).toISOString();
    memoryStore.setFlagged(u.id, true, past);
    expect(await isUserFlagged(u.id)).toBe(false);
  });
});
