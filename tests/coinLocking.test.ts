import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore, setUseMemoryStoreForTests } from '../server/store/memory.js';
import {
  claimAdReward,
  claimDailyReward,
  claimWelcomeBonus,
  deductCoins,
  transferGift,
} from '../server/services/coinService.js';

const SRC = readFileSync(join(process.cwd(), 'server/services/coinService.ts'), 'utf8');

function sliceFn(name: string): string {
  const start = SRC.indexOf(`export async function ${name}`);
  expect(start).toBeGreaterThan(-1);
  const next = SRC.indexOf('export async function ', start + 10);
  return next === -1 ? SRC.slice(start) : SRC.slice(start, next);
}

describe('coin row-lock (File 1 Phase 2)', () => {
  it('locks the user row in every previously racy mutation', () => {
    for (const name of [
      'claimWelcomeBonus',
      'deductCoins',
      'claimDailyReward',
      'claimAdReward',
      'transferGift',
    ]) {
      expect(sliceFn(name), `${name} must SELECT … FOR UPDATE`).toMatch(/FOR UPDATE/);
    }
  });

  it('memory deductCoins still rejects insufficient balance', () => {
    setUseMemoryStoreForTests(true);
    const user = memoryStore.register({
      fullName: 'LockTester',
      age: 25,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    memoryStore.loadCoins(user.id, 40);
    const result = memoryStore.deductCoins(user.id, 80);
    expect(result.ok).toBe(false);
    expect(result.balance).toBe(40);
  });

  it('memory service wrappers still work after lock change', async () => {
    setUseMemoryStoreForTests(true);
    const sender = memoryStore.register({
      fullName: 'GiftFrom',
      age: 25,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const receiver = memoryStore.register({
      fullName: 'GiftTo',
      age: 25,
      gender: 'Female',
      interests: ['Art'],
      passwordHash: hashPassword('pass1234'),
    });
    memoryStore.loadCoins(sender.id, 200);
    const spent = await deductCoins(sender.id, 50, 'test spend');
    expect(spent).toEqual({ ok: true, balance: 150 });
    const gift = await transferGift(sender.id, receiver.id, 50);
    expect(gift.ok).toBe(true);
    expect(gift.balance).toBe(100);
    expect(gift.receiverBalance).toBe(50);

    memoryStore.unlockWelcomeBonus(receiver.id);
    const welcome = await claimWelcomeBonus(receiver.id);
    expect(welcome.ok).toBe(true);
    const daily = await claimDailyReward(receiver.id);
    expect(daily.ok).toBe(true);
    const ad = await claimAdReward(receiver.id);
    expect(ad.ok).toBe(true);
  });
});
