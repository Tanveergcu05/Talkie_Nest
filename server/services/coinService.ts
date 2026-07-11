import { query } from '../db/pool.js';
import { memoryStore, useMemoryStore } from '../store/memory.js';

export interface CoinTransaction {
  id: string;
  amount: number;
  type: string;
  description: string;
  createdAt: string;
}

export async function getBalance(userId: string): Promise<number> {
  if (useMemoryStore) return memoryStore.getCoinBalance(userId);
  const result = await query<{ coins_balance: number }>(
    'SELECT coins_balance FROM users WHERE id = $1',
    [userId],
  );
  return result.rows[0]?.coins_balance ?? 0;
}

export async function hasPurchasedCoins(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.hasPurchasedCoins(userId);
  const result = await query<{ has_purchased_coins: boolean }>(
    'SELECT has_purchased_coins FROM users WHERE id = $1',
    [userId],
  );
  return result.rows[0]?.has_purchased_coins ?? false;
}

export async function hasClaimedWelcome(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.hasClaimedWelcome(userId);
  const result = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM coin_transactions WHERE user_id = $1 AND type = 'welcome'`,
    [userId],
  );
  return (result.rows[0]?.n ?? 0) > 0;
}

export async function hasUnlockedWelcome(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.hasUnlockedWelcome(userId);
  return false;
}

export async function unlockWelcomeBonus(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.unlockWelcomeBonus(userId);
  return false;
}

export async function claimWelcomeBonus(userId: string): Promise<{ ok: boolean; balance: number; error?: string }> {
  if (useMemoryStore) return memoryStore.claimWelcomeBonus(userId);
  const claimed = await hasClaimedWelcome(userId);
  if (claimed) return { ok: false, balance: await getBalance(userId), error: 'Already claimed' };
  return { ok: false, balance: await getBalance(userId), error: 'Welcome bonus not available yet' };
}

export async function getWalletInfo(userId: string) {
  const balance = await getBalance(userId);
  const hasPurchased = await hasPurchasedCoins(userId);
  const welcomeBonusClaimed = await hasClaimedWelcome(userId);
  const welcomeBonusUnlocked = await hasUnlockedWelcome(userId);
  return { balance, hasPurchased, welcomeBonusClaimed, welcomeBonusUnlocked };
}

export async function getCoinHistory(userId: string): Promise<CoinTransaction[]> {
  if (useMemoryStore) return memoryStore.getCoinHistory(userId);
  const result = await query<CoinTransaction & { created_at: string }>(
    `SELECT id, amount, type, description, created_at AS "createdAt"
     FROM coin_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [userId],
  );
  return result.rows;
}

export async function loadCoins(userId: string, amount: number): Promise<number> {
  if (useMemoryStore) return memoryStore.loadCoins(userId, amount);
  await query(
    `INSERT INTO coin_transactions (user_id, amount, type, description)
     VALUES ($1, $2, 'purchase', $3)`,
    [userId, amount, `Purchased ${amount} coins`],
  );
  const result = await query<{ coins_balance: number }>(
    `UPDATE users SET coins_balance = coins_balance + $2, has_purchased_coins = TRUE
     WHERE id = $1 RETURNING coins_balance`,
    [userId, amount],
  );
  return result.rows[0]?.coins_balance ?? 0;
}

export async function deductCoins(
  userId: string,
  amount: number,
  description = 'Coins spent',
): Promise<{ ok: boolean; balance: number }> {
  if (useMemoryStore) return memoryStore.deductCoins(userId, amount, description);
  const current = await getBalance(userId);
  if (current < amount) return { ok: false, balance: current };
  await query(
    `INSERT INTO coin_transactions (user_id, amount, type, description)
     VALUES ($1, $2, 'spend', $3)`,
    [userId, -amount, description],
  );
  const result = await query<{ coins_balance: number }>(
    `UPDATE users SET coins_balance = coins_balance - $2 WHERE id = $1 RETURNING coins_balance`,
    [userId, amount],
  );
  return { ok: true, balance: result.rows[0]?.coins_balance ?? 0 };
}

export async function grantWelcomeBonus(_userId: string): Promise<void> {
  /* Welcome bonus is claimed manually after Continue in chat */
}

const DAILY_REWARD_BASE = 50;
const DAILY_REWARD_STREAK_BONUS = 10;
const DAILY_REWARD_MAX_BONUS_DAYS = 7;

function dateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export interface DailyRewardResult {
  ok: boolean;
  balance: number;
  streak: number;
  reward: number;
  error?: string;
}

export async function claimDailyReward(userId: string): Promise<DailyRewardResult> {
  if (useMemoryStore) return memoryStore.claimDailyReward(userId);

  const row = await query<{ last_daily_claim: string | null; daily_streak: number; coins_balance: number }>(
    'SELECT last_daily_claim, daily_streak, coins_balance FROM users WHERE id = $1',
    [userId],
  );
  const u = row.rows[0];
  if (!u) return { ok: false, balance: 0, streak: 0, reward: 0, error: 'User not found' };

  const today = dateOnly(new Date());
  const yesterday = dateOnly(new Date(Date.now() - 86400_000));
  const lastClaim = u.last_daily_claim ? dateOnly(new Date(u.last_daily_claim)) : null;

  if (lastClaim === today) {
    return {
      ok: false, balance: u.coins_balance, streak: u.daily_streak, reward: 0,
      error: 'Already claimed today. Come back tomorrow!',
    };
  }

  const streak = lastClaim === yesterday ? u.daily_streak + 1 : 1;
  const bonusDays = Math.min(streak - 1, DAILY_REWARD_MAX_BONUS_DAYS);
  const reward = DAILY_REWARD_BASE + bonusDays * DAILY_REWARD_STREAK_BONUS;

  await query(
    `INSERT INTO coin_transactions (user_id, amount, type, description)
     VALUES ($1, $2, 'bonus', $3)`,
    [userId, reward, `Daily reward — day ${streak} streak`],
  );
  const updated = await query<{ coins_balance: number }>(
    `UPDATE users SET coins_balance = coins_balance + $2, last_daily_claim = $3, daily_streak = $4
     WHERE id = $1 RETURNING coins_balance`,
    [userId, reward, today, streak],
  );
  return { ok: true, balance: updated.rows[0]?.coins_balance ?? 0, streak, reward };
}

export async function getDailyRewardStatus(userId: string): Promise<{
  claimedToday: boolean;
  streak: number;
  nextReward: number;
}> {
  if (useMemoryStore) return memoryStore.getDailyRewardStatus(userId);
  const row = await query<{ last_daily_claim: string | null; daily_streak: number }>(
    'SELECT last_daily_claim, daily_streak FROM users WHERE id = $1',
    [userId],
  );
  const u = row.rows[0];
  const today = dateOnly(new Date());
  const yesterday = dateOnly(new Date(Date.now() - 86400_000));
  const lastClaim = u?.last_daily_claim ? dateOnly(new Date(u.last_daily_claim)) : null;
  const streak = u?.daily_streak ?? 0;
  const claimedToday = lastClaim === today;
  const nextStreak = claimedToday || lastClaim === yesterday ? streak + 1 : 1;
  const nextReward = DAILY_REWARD_BASE
    + Math.min(nextStreak - 1, DAILY_REWARD_MAX_BONUS_DAYS) * DAILY_REWARD_STREAK_BONUS;
  return { claimedToday, streak, nextReward };
}

export async function transferGift(
  senderId: string,
  receiverId: string,
  amount: number,
): Promise<{ ok: boolean; balance: number; receiverBalance?: number; error?: string }> {
  if (useMemoryStore) return memoryStore.transferGift(senderId, receiverId, amount);
  const MIN = 50;
  if (amount < MIN) return { ok: false, balance: await getBalance(senderId), error: `Minimum gift is ${MIN} coins` };
  const current = await getBalance(senderId);
  if (current < amount) return { ok: false, balance: current, error: 'Insufficient coins' };
  await query(
    `INSERT INTO coin_transactions (user_id, amount, type, description) VALUES ($1, $2, 'spend', $3)`,
    [senderId, -amount, `Gift sent`],
  );
  await query(`UPDATE users SET coins_balance = coins_balance - $2 WHERE id = $1`, [senderId, amount]);
  await query(
    `INSERT INTO coin_transactions (user_id, amount, type, description) VALUES ($1, $2, 'bonus', $3)`,
    [receiverId, amount, `Gift received`],
  );
  await query(`UPDATE users SET coins_balance = coins_balance + $2 WHERE id = $1`, [receiverId, amount]);
  return {
    ok: true,
    balance: await getBalance(senderId),
    receiverBalance: await getBalance(receiverId),
  };
}
