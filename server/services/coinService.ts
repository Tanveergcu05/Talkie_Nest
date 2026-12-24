import type { PoolClient } from 'pg';
import { query, withTransaction } from '../db/pool.js';
import {
  WELCOME_COINS,
  DAILY_REWARD_BASE,
  DAILY_REWARD_STREAK_BONUS,
  DAILY_REWARD_MAX_BONUS_DAYS,
  AD_REWARD_COINS,
  AD_REWARD_MAX_PER_DAY,
  AD_REWARD_COOLDOWN_MINUTES,
  WELCOME_NEEDS_CONTINUE,
  WELCOME_NEEDS_PHONE,
  WELCOME_PHONE_USED,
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
import { phoneHash } from '../utils/phoneHash.js';

export interface CoinTransaction {
  id: string;
  amount: number;
  type: string;
  description: string;
  createdAt: string;
}

type TransactionType = 'welcome' | 'purchase' | 'spend' | 'bonus';

/**
 * Change a balance and record it in the ledger, inside the caller's transaction.
 * Returns null, and writes nothing, when the user is missing or cannot afford it.
 */
export async function applyCoinChange(
  client: PoolClient,
  userId: string,
  amount: number,
  type: TransactionType,
  description: string,
): Promise<number | null> {
  const updated = await client.query<{ coins_balance: number }>(
    `UPDATE users SET coins_balance = coins_balance + $2
     WHERE id = $1 AND coins_balance + $2 >= 0
     RETURNING coins_balance`,
    [userId, amount],
  );
  if (!updated.rows[0]) return null;
  await client.query(
    `INSERT INTO coin_transactions (user_id, amount, type, description)
     VALUES ($1, $2, $3, $4)`,
    [userId, amount, type, description],
  );
  return updated.rows[0].coins_balance;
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

  return withTransaction(async (client) => {
    // Locks the account, so requests arriving together are paid once.
    const row = await client.query<{
      welcome_bonus_claimed: boolean; welcome_bonus_unlocked: boolean; coins_balance: number; phone: string | null;
    }>(
      `SELECT welcome_bonus_claimed, welcome_bonus_unlocked, coins_balance,
              CASE WHEN verification_phone_verified_at IS NOT NULL THEN verification_phone END AS phone
       FROM users WHERE id = $1 FOR UPDATE`,
      [userId],
    );
    const u = row.rows[0];
    if (!u) return { ok: false, balance: 0, error: 'User not found' };
    const refuse = (error: string) => ({ ok: false, balance: u.coins_balance, error });
    if (u.welcome_bonus_claimed) return refuse('Already claimed');
    if (!u.welcome_bonus_unlocked) return refuse(WELCOME_NEEDS_CONTINUE);
    if (!u.phone) return refuse(WELCOME_NEEDS_PHONE);

    // Accounts paid before the list of numbers existed are found by the number itself.
    const paidAccount = await client.query(
      `SELECT 1 FROM users
       WHERE verification_phone = $1 AND verification_phone_verified_at IS NOT NULL
         AND welcome_bonus_claimed = TRUE AND id <> $2 LIMIT 1`,
      [u.phone, userId],
    );
    const isNewPhone = !paidAccount.rowCount && !!(await client.query(
      'INSERT INTO welcome_bonus_phones (phone_hash) VALUES ($1) ON CONFLICT DO NOTHING',
      [phoneHash('welcome', u.phone)],
    )).rowCount;
    if (!isNewPhone) return refuse(WELCOME_PHONE_USED);

    await client.query('UPDATE users SET welcome_bonus_claimed = TRUE WHERE id = $1', [userId]);
    const balance = await applyCoinChange(
      client, userId, WELCOME_COINS, 'welcome', 'Welcome bonus — 1,000 coins',
    );
    return { ok: true, balance: balance ?? 0 };
  });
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
  return withTransaction(async (client) => {
    const balance = await applyCoinChange(client, userId, amount, 'purchase', `Purchased ${amount} coins`);
    await client.query('UPDATE users SET has_purchased_coins = TRUE WHERE id = $1', [userId]);
    return balance ?? 0;
  });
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

  const balance = await withTransaction(async (client) => {
    // The unique (platform, transaction_id) key makes a concurrent duplicate wait here,
    // then insert nothing, so one purchase is never credited twice.
    const receipt = await client.query(
      `INSERT INTO purchase_receipts
         (user_id, platform, product_id, transaction_id, receipt_data, coins_granted, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'verified')
       ON CONFLICT (platform, transaction_id) DO NOTHING`,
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
    if (!receipt.rowCount) return null;

    await client.query('UPDATE users SET has_purchased_coins = TRUE WHERE id = $1', [input.userId]);
    return applyCoinChange(
      client, input.userId, coinsToGrant, 'purchase',
      `Purchased ${coinsToGrant} coins (${input.productId})`,
    );
  });

  if (balance === null) {
    const wallet = await getWalletInfo(input.userId);
    return { ...wallet, coinsGranted: 0, duplicate: true };
  }

  if (input.platform === 'android' && !isDevSimulatedToken(token)) {
    try {
      await consumeGooglePlayPurchase(input.productId, token);
    } catch {
      // Coins already credited — consume failure does not roll back credit
    }
  }

  const wallet = await getWalletInfo(input.userId);
  return { ...wallet, balance, coinsGranted: coinsToGrant, duplicate: false };
}

export async function deductCoins(
  userId: string,
  amount: number,
  description = 'Coins spent',
): Promise<{ ok: boolean; balance: number }> {
  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, balance: await getBalance(userId) };
  }
  if (useMemoryStore) return memoryStore.deductCoins(userId, amount, description);
  const balance = await withTransaction((client) => (
    applyCoinChange(client, userId, -amount, 'spend', description)
  ));
  if (balance === null) return { ok: false, balance: await getBalance(userId) };
  return { ok: true, balance };
}

/** Give back coins for something that was paid for but could not be delivered. */
export async function refundCoins(userId: string, amount: number, description: string): Promise<number> {
  if (useMemoryStore) return memoryStore.refundCoins(userId, amount, description);
  const balance = await withTransaction((client) => (
    applyCoinChange(client, userId, amount, 'bonus', description)
  ));
  return balance ?? 0;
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

  return withTransaction(async (client) => {
    // Lock the user row so parallel claims run one after another.
    const row = await client.query<{ last_daily_claim: string | null; daily_streak: number; coins_balance: number }>(
      'SELECT last_daily_claim::text, daily_streak, coins_balance FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );
    const u = row.rows[0];
    if (!u) return { ok: false, balance: 0, streak: 0, reward: 0, error: 'User not found' };

    const today = dateOnly(new Date());
    const yesterday = dateOnly(new Date(Date.now() - 86400_000));
    const lastClaim = u.last_daily_claim;

    if (lastClaim === today) {
      return {
        ok: false, balance: u.coins_balance, streak: u.daily_streak, reward: 0,
        error: 'Already claimed today. Come back tomorrow!',
      };
    }

    const streak = lastClaim === yesterday ? u.daily_streak + 1 : 1;
    const bonusDays = Math.min(streak - 1, DAILY_REWARD_MAX_BONUS_DAYS);
    const reward = DAILY_REWARD_BASE + bonusDays * DAILY_REWARD_STREAK_BONUS;

    await client.query(
      'UPDATE users SET last_daily_claim = $2, daily_streak = $3 WHERE id = $1',
      [userId, today, streak],
    );
    const balance = await applyCoinChange(
      client, userId, reward, 'bonus', `Daily reward — day ${streak} streak`,
    );
    return { ok: true, balance: balance ?? 0, streak, reward };
  });
}

export async function getDailyRewardStatus(userId: string): Promise<{
  claimedToday: boolean;
  streak: number;
  nextReward: number;
}> {
  if (useMemoryStore) return memoryStore.getDailyRewardStatus(userId);
  const row = await query<{ last_daily_claim: string | null; daily_streak: number }>(
    'SELECT last_daily_claim::text, daily_streak FROM users WHERE id = $1',
    [userId],
  );
  const u = row.rows[0];
  const today = dateOnly(new Date());
  const yesterday = dateOnly(new Date(Date.now() - 86400_000));
  const lastClaim = u?.last_daily_claim ?? null;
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

type AdLimit = { balance: number; usedToday: number; error?: string };

async function checkAdLimit(
  run: (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>,
  userId: string,
): Promise<AdLimit | null> {
  const dayStart = `${dateOnly(new Date())}T00:00:00.000Z`;
  const { rows } = await run(
    `SELECT u.coins_balance,
            COUNT(t.id) FILTER (WHERE t.created_at >= $3)::int AS used_today,
            COALESCE(MAX(t.created_at) > NOW() - make_interval(mins => $4), FALSE) AS too_soon
     FROM users u
     LEFT JOIN coin_transactions t ON t.user_id = u.id AND t.type = 'bonus' AND t.description = $2
     WHERE u.id = $1
     GROUP BY u.id`,
    [userId, AD_REWARD_DESC, dayStart, AD_REWARD_COOLDOWN_MINUTES],
  );
  if (!rows[0]) return null;
  const usedToday = rows[0].used_today as number;
  return {
    balance: rows[0].coins_balance as number,
    usedToday,
    error: rows[0].too_soon
      ? `Wait ${AD_REWARD_COOLDOWN_MINUTES} minutes between ads.`
      : usedToday >= AD_REWARD_MAX_PER_DAY ? 'Daily ad limit reached. Come back tomorrow.' : undefined,
  };
}

async function grantAdReward(client: PoolClient, userId: string): Promise<AdRewardResult> {
  // Lock the user row so parallel claims cannot all pass the limits.
  await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
  const limit = await checkAdLimit((sql, params) => client.query(sql, params), userId);
  if (!limit) return { ok: false, balance: 0, reward: 0, error: 'User not found' };
  const remainingToday = Math.max(0, AD_REWARD_MAX_PER_DAY - limit.usedToday);
  if (limit.error) return { ok: false, balance: limit.balance, reward: 0, remainingToday, error: limit.error };
  const balance = await applyCoinChange(client, userId, AD_REWARD_COINS, 'bonus', AD_REWARD_DESC);
  return { ok: true, balance: balance ?? 0, reward: AD_REWARD_COINS, remainingToday: remainingToday - 1 };
}

/** Without Google's confirmation: only for test servers, where test ads send none. */
export async function claimAdReward(userId: string): Promise<AdRewardResult> {
  if (useMemoryStore) return memoryStore.claimAdReward(userId);
  return withTransaction((client) => grantAdReward(client, userId));
}

/** Pays for one ad view that Google confirmed. A repeated callback changes nothing. */
export async function payConfirmedAd(transactionId: string, userId: string): Promise<AdRewardResult | null> {
  return withTransaction(async (client) => {
    const receipt = await client.query(
      `INSERT INTO ad_reward_receipts (transaction_id, user_id)
       SELECT $1, id FROM users WHERE id::text = $2
       ON CONFLICT DO NOTHING RETURNING transaction_id`,
      [transactionId, userId],
    );
    if (!receipt.rows[0]) return null;
    const result = await grantAdReward(client, userId);
    if (result.ok) {
      await client.query('UPDATE ad_reward_receipts SET paid = TRUE WHERE transaction_id = $1', [transactionId]);
    }
    return result;
  });
}

/** Asked before an ad is shown, so nobody watches one that cannot pay. */
export async function getAdRewardStatus(userId: string) {
  // Google cannot reach a test server, and its test ads are never confirmed.
  const confirmedBy = env.nodeEnv === 'production' ? 'google' as const : 'app' as const;
  if (useMemoryStore) return { available: true, confirmedBy, reward: AD_REWARD_COINS };
  const limit = await checkAdLimit(query, userId);
  return {
    available: !!limit && !limit.error,
    error: limit?.error,
    remainingToday: Math.max(0, AD_REWARD_MAX_PER_DAY - (limit?.usedToday ?? 0)),
    confirmedBy,
    reward: AD_REWARD_COINS,
  };
}

export async function transferGift(
  senderId: string,
  receiverId: string,
  amount: number,
): Promise<{ ok: boolean; balance: number; receiverBalance?: number; error?: string }> {
  const MIN = 50;
  if (!Number.isInteger(amount) || amount < MIN) {
    return { ok: false, balance: await getBalance(senderId), error: `Minimum gift is ${MIN} coins` };
  }
  if (senderId === receiverId) {
    return { ok: false, balance: await getBalance(senderId), error: 'You cannot send a gift to yourself' };
  }
  if (useMemoryStore) return memoryStore.transferGift(senderId, receiverId, amount);

  return withTransaction(async (client) => {
    // Lock both rows in a fixed order so two people gifting each other cannot deadlock.
    const rows = await client.query<{ id: string; coins_balance: number }>(
      'SELECT id, coins_balance FROM users WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [[senderId, receiverId]],
    );
    const sender = rows.rows.find((r) => r.id === senderId);
    if (!sender || rows.rows.length < 2) {
      return { ok: false, balance: sender?.coins_balance ?? 0, error: 'User not found' };
    }
    const balance = await applyCoinChange(client, senderId, -amount, 'spend', 'Gift sent');
    if (balance === null) {
      return { ok: false, balance: sender.coins_balance, error: 'Insufficient coins' };
    }
    const receiverBalance = await applyCoinChange(client, receiverId, amount, 'bonus', 'Gift received');
    return { ok: true, balance, receiverBalance: receiverBalance ?? undefined };
  });
}
