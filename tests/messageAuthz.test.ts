import { beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import {
  memoryStore,
  resetMemoryStoreForTests,
  setUseMemoryStoreForTests,
} from '../server/store/memory.js';
import { deleteMessage, markViewOnceRead } from '../server/services/chatService.js';

function register(name: string) {
  return memoryStore.register({
    fullName: name,
    age: 24,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

describe('message authorization (File 1 Phase 3)', () => {
  beforeEach(() => {
    resetMemoryStoreForTests();
    setUseMemoryStoreForTests(true);
  });

  function setupChat() {
    const alice = register('AliceAuthz');
    const bob = register('BobAuthz');
    const stranger = register('StrangerAuthz');
    const chat = memoryStore.createChat(alice.id, bob.id, 'p2p', alice, bob);
    const msg = memoryStore.saveMessage(chat.chatId, alice.id, 'hello');
    const viewOnce = memoryStore.saveMessage(chat.chatId, alice.id, 'secret-pic', 'image', true);
    return { alice, bob, stranger, msg, viewOnce };
  }

  it('lets the sender delete a message for everyone', async () => {
    const { alice, msg } = setupChat();
    expect(await deleteMessage(msg.id, alice.id, 'everyone')).toBe(true);
    expect(memoryStore.getMessage(msg.id)?.is_deleted).toBe(true);
  });

  it('blocks a peer from deleting someone else\'s message for everyone', async () => {
    const { bob, msg } = setupChat();
    expect(await deleteMessage(msg.id, bob.id, 'everyone')).toBe(false);
    expect(memoryStore.getMessage(msg.id)?.is_deleted).toBe(false);
  });

  it('blocks a stranger from deleting for everyone', async () => {
    const { stranger, msg } = setupChat();
    expect(await deleteMessage(msg.id, stranger.id, 'everyone')).toBe(false);
  });

  it('lets a participant delete a received message for themselves only', async () => {
    const { bob, msg } = setupChat();
    expect(await deleteMessage(msg.id, bob.id, 'me')).toBe(true);
    expect(memoryStore.getMessage(msg.id)?.deleted_for).toBe('me');
    expect(memoryStore.getMessage(msg.id)?.is_deleted).toBe(false);
  });

  it('blocks a stranger from delete-for-me', async () => {
    const { stranger, msg } = setupChat();
    expect(await deleteMessage(msg.id, stranger.id, 'me')).toBe(false);
  });

  it('lets the recipient mark a view-once message as opened', async () => {
    const { bob, viewOnce } = setupChat();
    expect(await markViewOnceRead(viewOnce.id, bob.id)).toBe(true);
    expect(memoryStore.getMessage(viewOnce.id)?.deleted_for).toBe('viewed');
  });

  it('blocks the sender from burning their own view-once', async () => {
    const { alice, viewOnce } = setupChat();
    expect(await markViewOnceRead(viewOnce.id, alice.id)).toBe(false);
    expect(memoryStore.getMessage(viewOnce.id)?.deleted_for).toBeNull();
  });

  it('blocks a stranger from marking view-once as opened', async () => {
    const { stranger, viewOnce } = setupChat();
    expect(await markViewOnceRead(viewOnce.id, stranger.id)).toBe(false);
  });

  it('returns false for an unknown message id', async () => {
    const { alice } = setupChat();
    expect(await deleteMessage('00000000-0000-0000-0000-000000000000', alice.id, 'everyone')).toBe(false);
    expect(await markViewOnceRead('00000000-0000-0000-0000-000000000000', alice.id)).toBe(false);
  });
});
