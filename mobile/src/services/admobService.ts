import { Platform } from 'react-native';
import { AD_UNIT_REWARDED, USE_TEST_ADS } from '../constants/admob';

let initialized = false;
let initPromise: Promise<boolean> | null = null;

type AdsModule = typeof import('react-native-google-mobile-ads');

function getAds(): AdsModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-google-mobile-ads') as AdsModule;
  } catch {
    return null;
  }
}

export function isAdMobReady(): boolean {
  return initialized;
}

/** Wait until AdMob init finishes (ok or failed). Never throws. */
export async function ensureAdMobReady(): Promise<boolean> {
  if (initialized) return true;
  if (Platform.OS === 'web') return false;
  if (!initPromise) {
    initPromise = initAdMob();
  }
  return initPromise;
}

export async function initAdMob(): Promise<boolean> {
  if (initialized) return true;
  if (Platform.OS === 'web') return false;
  const ads = getAds();
  if (!ads) return false;
  try {
    const mobileAds = typeof ads.default === 'function' ? ads.default : ads.MobileAds;
    if (typeof mobileAds !== 'function') return false;
    await mobileAds().initialize();
    if (USE_TEST_ADS) {
      try {
        await mobileAds().setRequestConfiguration({
          testDeviceIdentifiers: ['EMULATOR'],
        });
      } catch (e) {
        console.warn('[AdMob] test device config skipped', e);
      }
    }
    initialized = true;
    return true;
  } catch (e) {
    console.warn('[AdMob] init failed', e);
    return false;
  }
}

export type RewardedAdResult =
  | { ok: true }
  | { ok: false; reason: 'unavailable' | 'dismissed' | 'error'; message: string };

/**
 * Load + show a rewarded ad. Resolves when the user earns the reward,
 * or fails if they close early / ad fails to load.
 */
export function showRewardedAd(): Promise<RewardedAdResult> {
  return new Promise((resolve) => {
    if (Platform.OS === 'web') {
      resolve({ ok: false, reason: 'unavailable', message: 'Ads are not available on web.' });
      return;
    }

    void (async () => {
      const ready = await ensureAdMobReady();
      const ads = getAds();
      if (!ready || !ads) {
        resolve({
          ok: false,
          reason: 'unavailable',
          message: 'Ads need a new app build. Run npm run phone:rebuild.',
        });
        return;
      }

      let earned = false;
      let settled = false;
      const finish = (result: RewardedAdResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      try {
        const rewarded = ads.RewardedAd.createForAdRequest(AD_UNIT_REWARDED, {
          requestNonPersonalizedAdsOnly: true,
        });

        const unsubLoaded = rewarded.addAdEventListener(ads.RewardedAdEventType.LOADED, () => {
          rewarded.show().catch(() => {
            finish({
              ok: false,
              reason: 'error',
              message: 'Could not show the ad. Try again in a moment.',
            });
          });
        });

        const unsubEarned = rewarded.addAdEventListener(
          ads.RewardedAdEventType.EARNED_REWARD,
          () => { earned = true; },
        );

        const unsubClosed = rewarded.addAdEventListener(ads.AdEventType.CLOSED, () => {
          unsubLoaded();
          unsubEarned();
          unsubClosed();
          unsubError();
          if (earned) finish({ ok: true });
          else {
            finish({
              ok: false,
              reason: 'dismissed',
              message: 'Watch the full ad to earn coins.',
            });
          }
        });

        const unsubError = rewarded.addAdEventListener(ads.AdEventType.ERROR, () => {
          unsubLoaded();
          unsubEarned();
          unsubClosed();
          unsubError();
          finish({
            ok: false,
            reason: 'error',
            message: 'Ad failed to load. Check your connection and try again.',
          });
        });

        rewarded.load();
      } catch {
        finish({
          ok: false,
          reason: 'unavailable',
          message: 'Ads need a new app build. Run npm run phone:rebuild.',
        });
      }
    })();
  });
}
