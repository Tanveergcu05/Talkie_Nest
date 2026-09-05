import { query, getPool } from '../db/pool.js';
import {
  WELCOME_COINS,
  DAILY_REWARD_BASE,
  DAILY_REWARD_STREAK_BONUS,
  DAILY_REWARD_MAX_BONUS_DAYS,
  AD_REWARD_COINS,
  AD_REWARD_MAX_PER_DAY,
  AD_REWARD_COOLDOWN_MINUTES,
} from '../constants/coins.js';
import { getCoinsForProduct, isValidProductId } from '../constants/products.js';
import { env } from '../config/env.js';
import {
  consumeGooglePlayPurchase,
  isDevSimulatedToken,
  verifyGooglePlayPurchase,
} from './playBillingService.js';
import { verifyAppStorePurchase } from './appleBillingService.js';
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
  const result = await query<{ welcome_bonus_claimed: boolean }>(
    'SELECT welcome_bonus_claimed FROM users WHERE id = $1',
    [userId],
  );
  return result.rows[0]?.welcome_bonus_claimed ?? false;
}

export async function hasUnlockedWelcome(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.hasUnlockedWelcome(userId);
  const result = await query<{ welcome_bonus_unlocked: boolean }>(
    'SELECT welcome_bonus_unlocked FROM users WHERE id = $1',
    [userId],
  );
  return result.rows[0]?.welcome_bonus_unlocked ?? false;
}

export async function unlockWelcomeBonus(userId: string): Promise<boolean> {
  if (useMemoryStore) return memoryStore.unlockWelcomeBonus(userId);
  const result = await query<{ welcome_bonus_unlocked: boolean }>(
    `UPDATE users
     SET welcome_bonus_unlocked = TRUE
     WHERE id = $1 AND welcome_bonus_unlocked = FALSE
     RETURNING welcome_bonus_unlocked`,
    [userId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function claimWelcomeBonus(userId: string): Promise<{ ok: boolean; balance: number; error?: string }> {
  if (useMemoryStore) return memoryStore.claimWelcomeBonus(userId);

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query<{ coins_balance: number }>(
      `UPDATE users
       SET coins_balance = coins_balance + $2,
           welcome_bonus_claimed = TRUE
       WHERE id = $1
         AND welcome_bonus_claimed = FALSE
         AND welcome_bonus_unlocked = TRUE
       RETURNING coins_balance`,
      [userId, WELCOME_COINS],
    );
    if (!updated.rows[0]) {
      await client.query('ROLLBACK');
      const row = await query<{
        welcome_bonus_claimed: boolean;
        welcome_bonus_unlocked: boolean;
        coins_balance: number;
      }>(
        `SELECT welcome_bonus_claimed, welcome_bonus_unlocked, coins_balance
         FROM users WHERE id = $1`,
        [userId],
      );
      const u = row.rows[0];
      if (!u) return { ok: false, balance: 0, error: 'User not found' };
      if (u.welcome_bonus_claimed) {
        return { ok: false, balance: u.coins_balance, error: 'Already claimed' };
      }
      return {
        ok: false,
        balance: u.coins_balance,
        error: 'Tap Continue in a chat first to unlock your bonus',
      };
    }
    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, description)
       VALUES ($1, $2, 'welcome', $3)`,
      [userId, WELCOME_COINS, 'Welcome bonus — 1,000 coins'],
    );
    await client.query('COMMIT');
    return { ok: true, balance: updated.rows[0].coins_balance };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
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

export interface VerifyPurchaseInput {
  userId: string;
  productId: string;
  purchaseToken: string;
  platform: 'android' | 'ios';
  orderId?: string;
}

export interface VerifyPurchaseOutput {
  balance: number;
  coinsGranted: number;
  duplicate: boolean;
  hasPurchased: boolean;
  welcomeBonusClaimed: boolean;
  welcomeBonusUnlocked: boolean;
}

export async function verifyAndCreditPurchase(input: VerifyPurchaseInput): Promise<VerifyPurchaseOutput> {
  if (useMemoryStore) return memoryStore.verifyAndCreditPurchase(input);

  if (!isValidProductId(input.productId)) {
    throw new Error('Unknown product');
  }

  const coinsToGrant = getCoinsForProduct(input.productId);
  const token = input.purchaseToken.trim();
  if (!token) throw new Error('purchaseToken required');

  let receiptTransactionId = token;

  if (isDevSimulatedToken(token)) {
    if (env.nodeEnv === 'production') {
      throw new Error('Simulated purchases are disabled in production');
    }
  } else if (input.platform === 'android') {
    await verifyGooglePlayPurchase(input.productId, token);
  } else if (input.platform === 'ios') {
    const apple = await verifyAppStorePurchase(input.productId, token, input.orderId);
    // Deduplicate on Apple transactionId (stable), not the full JWS blob
    receiptTransactionId = apple.transactionId;
  } else {
    throw new Error('Unsupported purchase platform');
  }

  const existing = await query<{ id: string; coins_granted: number }>(
    `SELECT id, coins_granted FROM purchase_receipts
     WHERE platform = $1 AND transaction_id = $2`,
    [input.platform, receiptTransactionId],
  );
  if (existing.rows[0]) {
    const wallet = await getWalletInfo(input.userId);
    return {
      ...wallet,
      coinsGranted: 0,
      duplicate: true,
    };
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const dupCheck = await client.query<{ id: string }>(
      `SELECT id FROM purchase_receipts
       WHERE platform = $1 AND transaction_id = $2
       FOR UPDATE`,
      [input.platform, receiptTransactionId],
    );
    if (dupCheck.rows[0]) {
      await client.query('ROLLBACK');
      const wallet = await getWalletInfo(input.userId);
      return { ...wallet, coinsGranted: 0, duplicate: true };
    }

    await client.query(
      `INSERT INTO purchase_receipts
         (user_id, platform, product_id, transaction_id, receipt_data, coins_granted, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'verified')`,
      [
        input.userId,
        input.platform,
        input.productId,
        receiptTransactionId,
        // Store raw token / JWS for audit; Android orderId when present
        input.platform === 'ios' ? token : (input.orderId ?? null),
        coinsToGrant,
      ],
    );

    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, description)
       VALUES ($1, $2, 'purchase', $3)`,
      [input.userId, coinsToGrant, `Purchased ${coinsToGrant} coins (${input.productId})`],
    );

    const balanceResult = await client.query<{ coins_balance: number }>(
      `UPDATE users
       SET coins_balance = coins_balance + $2, has_purchased_coins = TRUE
       WHERE id = $1
       RETURNING coins_balance`,
      [input.userId, coinsToGrant],
    );

    await client.query('COMMIT');

    if (
      input.platform === 'android'
      && !isDevSimulatedToken(token)
    ) {
      try {
        await consumeGooglePlayPurchase(input.productId, token);
      } catch {
        // Coins already credited — consume failure is logged but does not roll back credit
      }
    }

    const wallet = await getWalletInfo(input.userId);
    return {
      ...wallet,
      balance: balanceResult.rows[0]?.coins_balance ?? wallet.balance,
      coinsGranted: coinsToGrant,
      duplicate: false,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function deductCoins(
  userId: string,
  amount: number,
  description = 'Coins spent',
): Promise<{ ok: boolean; balance: number }> {
  if (useMemoryStore) return memoryStore.deductCoins(userId, amount, description);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, balance: await getBalance(userId) };
  }
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await client.query<{ coins_balance: number }>(
      `UPDATE users
       SET coins_balance = coins_balance - $2
       WHERE id = $1 AND coins_balance >= $2
       RETURNING coins_balance`,
      [userId, amount],
    );
    if (!result.rows[0]) {
      await client.query('ROLLBACK');
      return { ok: false, balance: await getBalance(userId) };
    }
    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, description)
       VALUES ($1, $2, 'spend', $3)`,
      [userId, -amount, description],
    );
    await client.query('COMMIT');
    return { ok: true, balance: result.rows[0].coins_balance };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Credit coins without marking a store purchase (refunds / corrections). */
export async function creditCoins(
  userId: string,
  amount: number,
  description: string,
  type: 'bonus' | 'spend' = 'bonus',
): Promise<number> {
  if (amount <= 0) return getBalance(userId);
  if (useMemoryStore) return memoryStore.creditCoins(userId, amount, description, type);
  const result = await query<{ coins_balance: number }>(
    `UPDATE users SET coins_balance = coins_balance + $2 WHERE id = $1 RETURNING coins_balance`,
    [userId, amount],
  );
  await query(
    `INSERT INTO coin_transactions (user_id, amount, type, description)
     VALUES ($1, $2, $3, $4)`,
    [userId, amount, type, description],
  );
  return result.rows[0]?.coins_balance ?? 0;
}

export async function grantWelcomeBonus(_userId: string): Promise<void> {
  /* Welcome bonus is claimed manually after Continue in chat */
}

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

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const row = await client.query<{ last_daily_claim: string | null; daily_streak: number; coins_balance: number }>(
      'SELECT last_daily_claim, daily_streak, coins_balance FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );
    const u = row.rows[0];
    if (!u) {
      await client.query('ROLLBACK');
      return { ok: false, balance: 0, streak: 0, reward: 0, error: 'User not found' };
    }

    const today = dateOnly(new Date());
    const yesterday = dateOnly(new Date(Date.now() - 86400_000));
    const lastClaim = u.last_daily_claim ? dateOnly(new Date(u.last_daily_claim)) : null;

    if (lastClaim === today) {
      await client.query('ROLLBACK');
      return {
        ok: false, balance: u.coins_balance, streak: u.daily_streak, reward: 0,
        error: 'Already claimed today. Come back tomorrow!',
      };
    }

    const streak = lastClaim === yesterday ? u.daily_streak + 1 : 1;
    const bonusDays = Math.min(streak - 1, DAILY_REWARD_MAX_BONUS_DAYS);
    const reward = DAILY_REWARD_BASE + bonusDays * DAILY_REWARD_STREAK_BONUS;

    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, description)
       VALUES ($1, $2, 'bonus', $3)`,
      [userId, reward, `Daily reward — day ${streak} streak`],
    );
    const updated = await client.query<{ coins_balance: number }>(
      `UPDATE users
       SET coins_balance = coins_balance + $2, last_daily_claim = $3, daily_streak = $4
       WHERE id = $1
         AND (last_daily_claim IS NULL OR (last_daily_claim AT TIME ZONE 'UTC')::date < $3::date)
       RETURNING coins_balance`,
      [userId, reward, today, streak],
    );
    if (!updated.rows[0]) {
      await client.query('ROLLBACK');
      return {
        ok: false, balance: u.coins_balance, streak: u.daily_streak, reward: 0,
        error: 'Already claimed today. Come back tomorrow!',
      };
    }
    await client.query('COMMIT');
    return { ok: true, balance: updated.rows[0].coins_balance, streak, reward };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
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

const AD_REWARD_DESC = 'Rewarded ad';

export interface AdRewardResult {
  ok: boolean;
  balance: number;
  reward: number;
  remainingToday?: number;
  error?: string;
}

export async function claimAdReward(userId: string): Promise<AdRewardResult> {
  if (useMemoryStore) return memoryStore.claimAdReward(userId);

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);

    const since = new Date(Date.now() - AD_REWARD_COOLDOWN_MINUTES * 60_000).toISOString();
    const recent = await client.query<{ created_at: string }>(
      `SELECT created_at FROM coin_transactions
       WHERE user_id = $1 AND type = 'bonus' AND description = $2 AND created_at > $3
       ORDER BY created_at DESC LIMIT 1`,
      [userId, AD_REWARD_DESC, since],
    );
    if (recent.rows[0]) {
      await client.query('ROLLBACK');
      const bal = await getBalance(userId);
      return {
        ok: false,
        balance: bal,
        reward: 0,
        error: `Wait ${AD_REWARD_COOLDOWN_MINUTES} minutes between ads.`,
      };
    }

    const dayStart = `${dateOnly(new Date())}T00:00:00.000Z`;
    const dayCount = await client.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM coin_transactions
       WHERE user_id = $1 AND type = 'bonus' AND description = $2 AND created_at >= $3`,
      [userId, AD_REWARD_DESC, dayStart],
    );
    const usedToday = Number(dayCount.rows[0]?.n ?? 0);
    if (usedToday >= AD_REWARD_MAX_PER_DAY) {
      await client.query('ROLLBACK');
      const bal = await getBalance(userId);
      return {
        ok: false,
        balance: bal,
        reward: 0,
        remainingToday: 0,
        error: 'Daily ad limit reached. Come back tomorrow.',
      };
    }

    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, description)
       VALUES ($1, $2, 'bonus', $3)`,
      [userId, AD_REWARD_COINS, AD_REWARD_DESC],
    );
    const updated = await client.query<{ coins_balance: number }>(
      `UPDATE users SET coins_balance = coins_balance + $2 WHERE id = $1 RETURNING coins_balance`,
      [userId, AD_REWARD_COINS],
    );
    await client.query('COMMIT');
    return {
      ok: true,
      balance: updated.rows[0]?.coins_balance ?? 0,
      reward: AD_REWARD_COINS,
      remainingToday: Math.max(0, AD_REWARD_MAX_PER_DAY - usedToday - 1),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function transferGift(
  senderId: string,
  receiverId: string,
  amount: number,
): Promise<{ ok: boolean; balance: number; receiverBalance?: number; error?: string }> {
  if (senderId === receiverId) {
    const balance = useMemoryStore
      ? (memoryStore.getUser(senderId)?.coins_balance ?? 0)
      : await getBalance(senderId);
    return { ok: false, balance, error: 'You cannot gift yourself' };
  }
  if (useMemoryStore) return memoryStore.transferGift(senderId, receiverId, amount);
  const MIN = 50;
  if (!Number.isFinite(amount) || amount < MIN) {
    return { ok: false, balance: await getBalance(senderId), error: `Minimum gift is ${MIN} coins` };
  }
  const giftAmount = Math.floor(amount);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const deducted = await client.query<{ coins_balance: number }>(
      `UPDATE users SET coins_balance = coins_balance - $2
       WHERE id = $1 AND coins_balance >= $2
       RETURNING coins_balance`,
      [senderId, giftAmount],
    );
    if (!deducted.rows[0]) {
      await client.query('ROLLBACK');
      return { ok: false, balance: await getBalance(senderId), error: 'Insufficient coins' };
    }
    const credited = await client.query<{ coins_balance: number }>(
      `UPDATE users SET coins_balance = coins_balance + $2 WHERE id = $1 RETURNING coins_balance`,
      [receiverId, giftAmount],
    );
    if (!credited.rows[0]) {
      await client.query('ROLLBACK');
      return { ok: false, balance: await getBalance(senderId), error: 'User not found' };
    }
    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, description) VALUES ($1, $2, 'spend', $3)`,
      [senderId, -giftAmount, 'Gift sent'],
    );
    await client.query(
      `INSERT INTO coin_transactions (user_id, amount, type, description) VALUES ($1, $2, 'bonus', $3)`,
      [receiverId, giftAmount, 'Gift received'],
    );
    await client.query('COMMIT');
    return {
      ok: true,
      balance: deducted.rows[0].coins_balance,
      receiverBalance: credited.rows[0].coins_balance,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
