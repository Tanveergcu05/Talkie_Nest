import { describe, expect, it } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore, setUseMemoryStoreForTests } from '../server/store/memory.js';
import {
  REPORT_ALREADY_FILED,
  REPORT_NOT_ALLOWED,
  REPORT_REQUIRES_CHAT,
  submitReport,
} from '../server/services/chatService.js';
import { createAppChecker, api, registerUser, TEST_PASSWORD } from './helpers/appFactory.js';

setUseMemoryStoreForTests(true);

function register(name: string) {
  return memoryStore.register({
    fullName: name,
    age: 24,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

function openP2p(a: ReturnType<typeof register>, b: ReturnType<typeof register>) {
  return memoryStore.createChat(a.id, b.id, 'p2p', a, b);
}

describe('report anti-abuse (File 2 Phase 2)', () => {
  it('rejects a report without a chat', async () => {
    const a = register('NoChat A');
    const b = register('NoChat B');
    await expect(submitReport(a.id, b.id, null, 'Spam')).rejects.toThrow(REPORT_REQUIRES_CHAT);
    expect(memoryStore.isFlagged(b.id)).toBe(false);
  });

  it('rejects a report when the pair never shared that p2p chat', async () => {
    const a = register('Stranger A');
    const b = register('Stranger B');
    const c = register('Stranger C');
    const chat = openP2p(a, b);
    await expect(submitReport(c.id, b.id, chat.chatId, 'Harassment')).rejects.toThrow(REPORT_NOT_ALLOWED);
  });

  it('rejects a report against an AI companion chat', async () => {
    const a = register('Ai Reporter');
    const aiChat = memoryStore.createChat(a.id, null, 'ai_test', a);
    await expect(submitReport(a.id, 'not-a-real-peer', aiChat.chatId, 'Fake profile')).rejects.toThrow(REPORT_NOT_ALLOWED);
  });

  it('accepts one report from a real p2p chat and does not auto-restrict', async () => {
    const a = register('Peer A');
    const b = register('Peer B');
    const chat = openP2p(a, b);
    await submitReport(a.id, b.id, chat.chatId, 'Inappropriate behavior');
    expect(memoryStore.isFlagged(b.id)).toBe(false);
  });

  it('rejects a second report from the same person within 24h', async () => {
    const a = register('Dup A');
    const b = register('Dup B');
    const chat = openP2p(a, b);
    await submitReport(a.id, b.id, chat.chatId, 'Spam');
    await expect(submitReport(a.id, b.id, chat.chatId, 'Spam')).rejects.toThrow(REPORT_ALREADY_FILED);
  });

  it('five distinct p2p reporters still do not auto-ban the target', async () => {
    const target = register('Mass Target');
    for (let i = 0; i < 5; i++) {
      const reporter = register(`Mass Rep ${i}`);
      const chat = openP2p(reporter, target);
      await submitReport(reporter.id, target.id, chat.chatId, 'Harassment');
    }
    expect(memoryStore.isFlagged(target.id)).toBe(false);
  });

  it('HTTP report requires chatId and a shared p2p chat', async () => {
    const app = createAppChecker();
    const a = await registerUser(app, 'Http Reporter');
    const b = await registerUser(app, 'Http Target');
    const missing = await api(app, 'POST', '/api/chat/report', {
      token: a.token,
      body: { reportedUserId: b.user.id, reason: 'Spam' },
    });
    expect(missing.status).toBe(400);
    expect(String((missing.body as { error?: string }).error)).toMatch(/chatId required/i);

    const aMem = memoryStore.login('Http Reporter', TEST_PASSWORD);
    const bMem = memoryStore.login('Http Target', TEST_PASSWORD);
    const chat = memoryStore.createChat(aMem.id, bMem.id, 'p2p', aMem, bMem);
    const ok = await api<{ ok: boolean }>(app, 'POST', '/api/chat/report', {
      token: a.token,
      body: { reportedUserId: b.user.id, chatId: chat.chatId, reason: 'Spam' },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.ok).toBe(true);
    expect(memoryStore.isFlagged(b.user.id)).toBe(false);
  });
});
