/** Coins granted when a user claims the welcome bonus after unlocking in chat. */
export const WELCOME_COINS = 1000;

export const DAILY_REWARD_BASE = 50;
export const DAILY_REWARD_STREAK_BONUS = 10;
export const DAILY_REWARD_MAX_BONUS_DAYS = 7;

/** New users start at 0; welcome bonus is claimed separately after chat unlock. */
export const DEFAULT_COINS_BALANCE = 0;

/** Coins granted after watching a rewarded AdMob ad (client must complete the ad first). */
export const AD_REWARD_COINS = 50;
/** Max rewarded-ad claims per UTC day. */
export const AD_REWARD_MAX_PER_DAY = 5;
/** Minimum minutes between rewarded-ad claims. */
export const AD_REWARD_COOLDOWN_MINUTES = 15;
