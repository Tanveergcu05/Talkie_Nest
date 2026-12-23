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

/** Invite Friends: paid when the friend has verified a phone number that is new to TalkieNest. */
export const REFERRAL_INVITER_COINS = 300;
export const REFERRAL_FRIEND_COINS = 200;
/** Extra coins for the inviter on reaching this many friends. */
export const REFERRAL_MILESTONES = [
  { friends: 3, coins: 300 },
  { friends: 10, coins: 1000 },
  { friends: 25, coins: 3000 },
] as const;
/** A new account can use a friend's code this long. */
export const REFERRAL_CODE_DAYS = 7;
