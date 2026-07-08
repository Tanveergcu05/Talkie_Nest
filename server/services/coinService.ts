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
