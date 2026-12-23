import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import {
  memoryStore,
  setUseMemoryStoreForTests,
  resetMemoryStoreForTests,
} from '../server/store/memory.js';
import {
  deleteUserAccount,
} from '../server/services/accountDeletionService.js';
import { getUserById, loginUser } from '../server/services/authService.js';
import { INVALID_CREDENTIALS } from '../server/constants/account.js';

beforeAll(() => {
  setUseMemoryStoreForTests(true);
});

beforeEach(() => {
  resetMemoryStoreForTests();
});

describe('account deletion', () => {
  it('requires DELETE confirmation and valid password', async () => {
    const user = memoryStore.register({
      fullName: 'DeleteMe',
      age: 25,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('securePass1'),
    });

    await expect(deleteUserAccount(user.id, 'securePass1', 'WRONG'))
      .rejects.toThrow(/DELETE/i);
    await expect(deleteUserAccount(user.id, 'wrongPass1', 'DELETE'))
      .rejects.toThrow(/password/i);
    expect(await getUserById(user.id)).not.toBeNull();
  });

  it('permanently removes user and blocks login', async () => {
    const user = memoryStore.register({
      fullName: 'GoneUser',
      age: 28,
      gender: 'Female',
      interests: ['Art'],
      passwordHash: hashPassword('deleteMe99'),
    });

    await deleteUserAccount(user.id, 'deleteMe99', 'DELETE');

    expect(await getUserById(user.id)).toBeNull();
    await expect(loginUser('GoneUser', 'deleteMe99')).rejects.toThrow(INVALID_CREDENTIALS);
  });

  it('removes chats started by deleted user', async () => {
    const userA = memoryStore.register({
      fullName: 'UserA',
      age: 22,
      gender: 'Male',
      interests: ['Sports'],
      passwordHash: hashPassword('pass1234'),
    });
    const userB = memoryStore.register({
      fullName: 'UserB',
      age: 23,
      gender: 'Female',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });

    const match = memoryStore.createChat(userA.id, userB.id, 'p2p', userB, userA);
    await deleteUserAccount(userA.id, 'pass1234', 'DELETE');

    expect(memoryStore.getChat(match.roomId)).toBeNull();
    expect(await getUserById(userB.id)).not.toBeNull();
  });

  it('scrubs message content via anonymizeUserContent', () => {
    const user = memoryStore.register({
      fullName: 'MsgUser',
      age: 24,
      gender: 'Male',
      interests: ['Tech'],
      passwordHash: hashPassword('pass1234'),
    });
    const peer = memoryStore.register({
      fullName: 'Peer',
      age: 24,
      gender: 'Female',
      interests: ['Art'],
      passwordHash: hashPassword('pass1234'),
    });
    const match = memoryStore.createChat(peer.id, user.id, 'p2p', user, peer);
    memoryStore.saveMessage(match.chatId, user.id, 'Private note');
    memoryStore.anonymizeUserContent(user.id);
    const visible = memoryStore.getMessages(match.chatId, peer.id);
    expect(visible.every((m) => m.text !== 'Private note')).toBe(true);
  });

  it('clears coin transactions for deleted user', async () => {
    const user = memoryStore.register({
      fullName: 'CoinUser',
      age: 30,
      gender: 'Male',
      interests: ['Games'],
      passwordHash: hashPassword('pass1234'),
    });
    memoryStore.loadCoins(user.id, 500);

    await deleteUserAccount(user.id, 'pass1234', 'DELETE');

    expect(memoryStore.adminListTransactions()).toHaveLength(0);
    expect(memoryStore.adminStats().totalUsers).toBe(0);
  });
});
