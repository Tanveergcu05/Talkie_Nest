/**
 * AdMob unit IDs for TalkieNest.
 * Phone rebuilds embed JS with __DEV__=false, so never gate test ads on __DEV__.
 * Local / USB / preview-dev builds use Google sample units; store builds use prod.
 */

import { IS_STORE_BUILD } from './links';

/** Production App ID (also set in app.config.ts plugin). */
export const ADMOB_ANDROID_APP_ID = 'ca-app-pub-5878879886685002~8434408222';

const PROD_BANNER = 'ca-app-pub-5878879886685002/7803852834';
const PROD_REWARDED = 'ca-app-pub-5878879886685002/9991032477';

/** Google official sample units — use while developing. */
const TEST_BANNER = 'ca-app-pub-3940256099942544/6300978111';
const TEST_REWARDED = 'ca-app-pub-3940256099942544/5224354917';

/** Coins granted by the server after a successful rewarded ad. */
export const AD_REWARD_COINS = 50;

/** True for USB / local APKs — Google test creatives, not live inventory. */
export const USE_TEST_ADS = !IS_STORE_BUILD;

export const AD_UNIT_BANNER = USE_TEST_ADS ? TEST_BANNER : PROD_BANNER;
export const AD_UNIT_REWARDED = USE_TEST_ADS ? TEST_REWARDED : PROD_REWARDED;
