import { describe, it, expect } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import {
  DAILY_REWARD_BASE,
  DAILY_REWARD_STREAK_BONUS,
  DAILY_REWARD_MAX_BONUS_DAYS,
  AD_REWARD_COINS,
} from '../server/constants/coins.js';

function register(name: string) {
  return memoryStore.register({
    fullName: name,
    age: 24,
    gender: 'Female',
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

describe('daily reward math', () => {
  it('first claim is the base amount and previews day-2 as base plus streak bonus', () => {
    const u = register('Daily One');
    const claim = memoryStore.claimDailyReward(u.id);
    expect(claim.ok).toBe(true);
    expect(claim.reward).toBe(DAILY_REWARD_BASE);
    const status = memoryStore.getDailyRewardStatus(u.id);
    expect(status.claimedToday).toBe(true);
    expect(status.streak).toBe(1);
    expect(status.nextReward).toBe(DAILY_REWARD_BASE + DAILY_REWARD_STREAK_BONUS);
  });

  it('unknown user cannot claim a daily reward', () => {
    const result = memoryStore.claimDailyReward('missing');
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/not found/i);
  });

  it('continues a streak from yesterday and caps the bonus at 7 extra days', () => {
    const u = register('Streaker');
    const yesterday = (() => {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return d.toISOString().slice(0, 10);
    })();
    const stored = memoryStore.getUser(u.id)!;
    stored.last_daily_claim = yesterday;
    stored.daily_streak = 7;
    const claim = memoryStore.claimDailyReward(u.id);
    expect(claim.ok).toBe(true);
    expect(claim.streak).toBe(8);
    expect(claim.reward).toBe(DAILY_REWARD_BASE + DAILY_REWARD_MAX_BONUS_DAYS * DAILY_REWARD_STREAK_BONUS);
  });

  it('resets streak when the previous claim was not yesterday', () => {
    const u = register('Broken Streak');
    const stored = memoryStore.getUser(u.id)!;
    stored.last_daily_claim = '2000-01-01';
    stored.daily_streak = 5;
    const claim = memoryStore.claimDailyReward(u.id);
    expect(claim.ok).toBe(true);
    expect(claim.streak).toBe(1);
    expect(claim.reward).toBe(DAILY_REWARD_BASE);
  });
});

describe('ad reward limits', () => {
  it('credits the ad amount once then blocks immediate repeats (cooldown)', () => {
    const u = register('Ad Watcher');
    const first = memoryStore.claimAdReward(u.id);
    expect(first.ok).toBe(true);
    expect(first.reward).toBe(AD_REWARD_COINS);
    expect(first.balance).toBe(AD_REWARD_COINS);
    const second = memoryStore.claimAdReward(u.id);
    expect(second.ok).toBe(false);
    expect(second.error).toMatch(/15 minutes/i);
    expect(second.balance).toBe(AD_REWARD_COINS);
  });

  it('fails for a missing user', () => {
    expect(memoryStore.claimAdReward('nope').ok).toBe(false);
  });
});

describe('gifts and concurrent spends', () => {
  it('rejects gifts to a missing user and when the sender is short', () => {
    const sender = register('Giver');
    memoryStore.loadCoins(sender.id, 80);
    expect(memoryStore.transferGift(sender.id, 'missing', 50).ok).toBe(false);
    const peer = register('Receiver');
    const short = memoryStore.transferGift(sender.id, peer.id, 50);
    expect(short.ok).toBe(true);
    const broke = memoryStore.transferGift(sender.id, peer.id, 50);
    expect(broke.ok).toBe(false);
    expect(broke.error).toMatch(/Insufficient/i);
  });

  it('does not let two spends overdraw the same wallet', () => {
    const u = register('Racer');
    memoryStore.loadCoins(u.id, 150);
    const first = memoryStore.deductCoins(u.id, 100, 'A');
    const second = memoryStore.deductCoins(u.id, 100, 'B');
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(memoryStore.getCoinBalance(u.id)).toBe(50);
  });

  it('rejects self-gifts, NaN amounts, and non-positive spends', () => {
    const u = register('Self Gift');
    memoryStore.loadCoins(u.id, 200);
    expect(memoryStore.transferGift(u.id, u.id, 50).ok).toBe(false);
    expect(memoryStore.transferGift(u.id, u.id, 50).error).toMatch(/yourself/i);
    expect(memoryStore.getCoinBalance(u.id)).toBe(200);
    expect(memoryStore.transferGift(u.id, register('Peer').id, Number.NaN).ok).toBe(false);
    expect(memoryStore.deductCoins(u.id, 0).ok).toBe(false);
    expect(memoryStore.deductCoins(u.id, -50).ok).toBe(false);
    expect(memoryStore.deductCoins(u.id, Number.NaN).ok).toBe(false);
    expect(memoryStore.getCoinBalance(u.id)).toBe(200);
  });
});
