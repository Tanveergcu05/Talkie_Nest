import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { AD_UNIT_BANNER, USE_TEST_ADS } from '../../constants/admob';
import { ensureAdMobReady } from '../../services/admobService';

/** Bottom Explore banner — fails soft if native AdMob module is missing. */
export default function ExploreBannerAd() {
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(Platform.OS === 'web');

  const Banner = useMemo(() => {
    if (Platform.OS === 'web') return null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('react-native-google-mobile-ads');
      if (!mod?.BannerAd || !mod?.BannerAdSize) return null;
      return { BannerAd: mod.BannerAd as React.ComponentType<any>, BannerAdSize: mod.BannerAdSize };
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    ensureAdMobReady()
      .then((ok) => {
        if (!cancelled) setReady(ok);
      })
      .catch(() => {
        if (!cancelled) setHidden(true);
      });
    return () => { cancelled = true; };
  }, []);

  if (hidden || !Banner || !ready) return null;

  const { BannerAd, BannerAdSize } = Banner;
  const size = BannerAdSize?.ANCHORED_ADAPTIVE_BANNER ?? BannerAdSize?.BANNER;
  if (!size) return null;

  return (
    <View style={styles.wrap}>
      <BannerAd
        unitId={AD_UNIT_BANNER}
        size={size}
        requestOptions={{ requestNonPersonalizedAdsOnly: true }}
        onAdFailedToLoad={(err: unknown) => {
          if (USE_TEST_ADS) {
            console.warn('[AdMob] banner failed', err);
          }
          setHidden(true);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
});
