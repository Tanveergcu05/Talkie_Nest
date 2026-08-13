/**
 * AdMob unit IDs for TalkieNest.
 * In __DEV__ we always use Google sample test IDs (safe for the AdMob account).
 */

/** Production App ID (also set in app.config.ts plugin). */
export const ADMOB_ANDROID_APP_ID = 'ca-app-pub-5878879886685002~8434408222';

const PROD_BANNER = 'ca-app-pub-5878879886685002/7803852834';
const PROD_REWARDED = 'ca-app-pub-5878879886685002/9991032477';

/** Google official sample units — use while developing. */
const TEST_BANNER = 'ca-app-pub-3940256099942544/6300978111';
const TEST_REWARDED = 'ca-app-pub-3940256099942544/5224354917';

/** Coins granted by the server after a successful rewarded ad. */
export const AD_REWARD_COINS = 50;

export const AD_UNIT_BANNER = __DEV__ ? TEST_BANNER : PROD_BANNER;
export const AD_UNIT_REWARDED = __DEV__ ? TEST_REWARDED : PROD_REWARDED;
