import { describe, it, expect, beforeEach } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import {
  memoryStore,
  setUseMemoryStoreForTests,
  resetMemoryStoreForTests,
} from '../server/store/memory.js';
import { verifyAndCreditPurchase } from '../server/services/coinService.js';
import { isDevSimulatedToken } from '../server/services/playBillingService.js';

function registerUser(name: string) {
  return memoryStore.register({
    fullName: name,
    age: 25,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

describe('purchase verification', () => {
  beforeEach(() => {
    resetMemoryStoreForTests();
    setUseMemoryStoreForTests(true);
  });

  it('detects dev simulation tokens', () => {
    expect(isDevSimulatedToken('dev_sim_abc')).toBe(true);
    expect(isDevSimulatedToken('real_google_token')).toBe(false);
  });

  it('credits coins once for a verified dev purchase', async () => {
    const user = registerUser('Buyer');
    const token = 'dev_sim_test_token_1';

    const first = await verifyAndCreditPurchase({
      userId: user.id,
      productId: 'coins_500',
      purchaseToken: token,
      platform: 'android',
    });

    expect(first.duplicate).toBe(false);
    expect(first.coinsGranted).toBe(500);
    expect(first.balance).toBe(500);
    expect(first.hasPurchased).toBe(true);
  });

  it('rejects duplicate receipts — coins credited only once', async () => {
    const user = registerUser('DupUser');
    const token = 'dev_sim_duplicate_token';

    const first = await verifyAndCreditPurchase({
      userId: user.id,
      productId: 'coins_1200',
      purchaseToken: token,
      platform: 'android',
    });
    expect(first.coinsGranted).toBe(1200);
    expect(first.balance).toBe(1200);

    const second = await verifyAndCreditPurchase({
      userId: user.id,
      productId: 'coins_1200',
      purchaseToken: token,
      platform: 'android',
    });

    expect(second.duplicate).toBe(true);
    expect(second.coinsGranted).toBe(0);
    expect(second.balance).toBe(1200);
  });

  it('maps product packages to correct coin amounts', async () => {
    const user = registerUser('PackUser');

    const result = await verifyAndCreditPurchase({
      userId: user.id,
      productId: 'coins_3000',
      purchaseToken: 'dev_sim_pack_3000',
      platform: 'android',
    });

    expect(result.coinsGranted).toBe(3000);
    expect(result.balance).toBe(3000);
  });

  it('rejects unknown products', async () => {
    const user = registerUser('BadProduct');
    await expect(
      verifyAndCreditPurchase({
        userId: user.id,
        productId: 'coins_9999',
        purchaseToken: 'dev_sim_bad',
        platform: 'android',
      }),
    ).rejects.toThrow(/unknown product/i);
  });

  it('credits coins for ios platform with a simulated token', async () => {
    const user = registerUser('IosBuyer');
    const result = await verifyAndCreditPurchase({
      userId: user.id,
      productId: 'coins_500',
      purchaseToken: 'dev_sim_ios_token_1',
      platform: 'ios',
    });
    expect(result.duplicate).toBe(false);
    expect(result.coinsGranted).toBe(500);
    expect(result.balance).toBe(500);
  });
});
