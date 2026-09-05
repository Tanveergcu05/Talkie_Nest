import { describe, expect, it } from 'vitest';
import { createAppChecker, api, registerUser } from '../helpers/appFactory.js';
import { memoryStore } from '../../server/store/memory.js';
import { transferGift, deductCoins, claimWelcomeBonus } from '../../server/services/coinService.js';
import { saveMessage } from '../../server/services/chatService.js';
import { WELCOME_COINS } from '../../server/constants/coins.js';
import { MAX_CHAT_TEXT } from '../../server/utils/validation.js';
import { env } from '../../server/config/env.js';

const app = createAppChecker();

describe('break: coins / gifts / duplicate submissions', () => {
  it('rejects NaN, Infinity, floats, and negative gift amounts without corrupting balances', async () => {
    const sender = memoryStore.register({
      fullName: 'Gift Sender', age: 24, gender: 'Male', interests: ['Music'],
    });
    const receiver = memoryStore.register({
      fullName: 'Gift Recv', age: 24, gender: 'Female', interests: ['Art'],
    });
    memoryStore.loadCoins(sender.id, 500);
    const before = memoryStore.getCoinBalance(sender.id);

    for (const amount of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 50.5, -50, 0, 49]) {
      const result = await transferGift(sender.id, receiver.id, amount);
      expect(result.ok, `amount=${String(amount)}`).toBe(false);
      expect(memoryStore.getCoinBalance(sender.id)).toBe(before);
      expect(memoryStore.getCoinBalance(receiver.id)).toBe(0);
    }

    const self = await transferGift(sender.id, sender.id, 50);
    expect(self.ok).toBe(false);
    expect(self.error).toMatch(/yourself/i);
    expect(memoryStore.getCoinBalance(sender.id)).toBe(before);
  });

  it('rejects non-finite deductCoins amounts', async () => {
    const user = memoryStore.register({
      fullName: 'Deduct User', age: 24, gender: 'Male', interests: ['Music'],
    });
    memoryStore.loadCoins(user.id, 200);
    expect((await deductCoins(user.id, Number.NaN)).ok).toBe(false);
    expect((await deductCoins(user.id, Number.POSITIVE_INFINITY)).ok).toBe(false);
    expect((await deductCoins(user.id, -10)).ok).toBe(false);
    expect(memoryStore.getCoinBalance(user.id)).toBe(200);
  });

  it('duplicate welcome claims cannot double-credit', async () => {
    const { token, user } = await registerUser(app, 'Welcome Racer');
    memoryStore.unlockWelcomeBonus(user.id);
    const [a, b, c] = await Promise.all([
      api<{ balance?: number; error?: string }>(app, 'POST', '/api/coins/claim-welcome', { token }),
      api<{ balance?: number; error?: string }>(app, 'POST', '/api/coins/claim-welcome', { token }),
      api<{ balance?: number; error?: string }>(app, 'POST', '/api/coins/claim-welcome', { token }),
    ]);
    const statuses = [a, b, c].map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 400 || s === 403).length).toBe(2);
    expect(memoryStore.getCoinBalance(user.id)).toBe(WELCOME_COINS);

    const again = await claimWelcomeBonus(user.id);
    expect(again.ok).toBe(false);
    expect(again.error).toMatch(/already claimed/i);
  });

  it('coin load rejects invalid / huge / non-numeric amounts', async () => {
    const { token } = await registerUser(app, 'Load Break');
    expect((await api(app, 'POST', '/api/coins/load', { token, body: { amount: Number.NaN } })).status).toBe(400);
    expect((await api(app, 'POST', '/api/coins/load', { token, body: { amount: 99_999 } })).status).toBe(400);
    expect((await api(app, 'POST', '/api/coins/load', { token, body: { amount: -1 } })).status).toBe(400);
    expect((await api(app, 'POST', '/api/coins/load', { token, body: { amount: 'lots' } })).status).toBe(400);
  });

  it('admin coin adjust rejects NaN and missing body', async () => {
    const { user } = await registerUser(app, 'Admin Target');
    const nan = await api(app, 'POST', `/api/admin/users/${user.id}/coins`, {
      adminKey: env.adminKey,
      body: { amount: Number.NaN },
    });
    expect(nan.status).toBe(400);

    const missing = await api(app, 'POST', `/api/admin/users/${user.id}/coins`, {
      adminKey: env.adminKey,
    });
    expect(missing.status).toBe(400);
  });
});

describe('break: chat messages', () => {
  it('rejects empty, non-string, and extremely long text messages', async () => {
    const a = memoryStore.register({
      fullName: 'Msg A', age: 24, gender: 'Male', interests: ['Music'],
    });
    const b = memoryStore.register({
      fullName: 'Msg B', age: 24, gender: 'Female', interests: ['Art'],
    });
    const opened = memoryStore.openChatWithPeer(a.id, b.id);
    expect(opened).toBeTruthy();

    await expect(saveMessage(opened!.chatId, a.id, 'x'.repeat(MAX_CHAT_TEXT + 1), 'text')).rejects.toThrow(/too long/i);
    await expect(saveMessage(opened!.chatId, a.id, 123 as unknown as string, 'text')).rejects.toThrow(/required/i);

    const ok = await saveMessage(opened!.chatId, a.id, 'hello 🐣 你好', 'text');
    expect(ok.text).toBe('hello 🐣 你好');
  });
});
