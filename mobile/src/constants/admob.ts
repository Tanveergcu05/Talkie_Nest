/**
 * AdMob unit IDs for TalkieNest.
 * Google sample test IDs unless this is a Play Store production build.
 * (__DEV__ is often false in EAS development clients — do not key off it.)
 */

import { APP_VARIANT } from './links';

/** Production App ID (also set in app.config.ts plugin). */
export const ADMOB_ANDROID_APP_ID = 'ca-app-pub-5878879886685002~8434408222';

const PROD_BANNER = 'ca-app-pub-5878879886685002/7803852834';
const PROD_REWARDED = 'ca-app-pub-5878879886685002/9991032477';

/** Google official sample units — safe while developing. */
const TEST_BANNER = 'ca-app-pub-3940256099942544/6300978111';
const TEST_REWARDED = 'ca-app-pub-3940256099942544/5224354917';

/** Coins granted by the server after a successful rewarded ad. */
export const AD_REWARD_COINS = 50;

const useProdAds = APP_VARIANT === 'production';

export const AD_UNIT_BANNER = useProdAds ? PROD_BANNER : TEST_BANNER;
export const AD_UNIT_REWARDED = useProdAds ? PROD_REWARDED : TEST_REWARDED;
export const USING_TEST_ADS = !useProdAds;

