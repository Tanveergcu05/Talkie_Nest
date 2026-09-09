import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, Platform, Text } from 'react-native';
import { AD_UNIT_BANNER, USING_TEST_ADS } from '../../constants/admob';
import { ensureAdMobReady } from '../../services/admobService';
import { colors } from '../../theme';

/** Bottom banner — uses Google test units outside production; retries on failure. */
export default function ExploreBannerAd() {
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(Platform.OS === 'web');
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);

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

  const onFail = useCallback(() => {
    setFailed(true);
    setTimeout(() => {
      setFailed(false);
      setNonce((n) => n + 1);
    }, 8000);
  }, []);

  if (hidden || !Banner || !ready) {
    return <View style={styles.slot} />;
  }

  const { BannerAd, BannerAdSize } = Banner;
  const size = BannerAdSize?.ANCHORED_ADAPTIVE_BANNER ?? BannerAdSize?.BANNER;
  if (!size) return <View style={styles.slot} />;

  return (
    <View style={styles.wrap}>
      {failed ? (
        <Text style={styles.hint}>{USING_TEST_ADS ? 'Loading test ad…' : 'Loading ad…'}</Text>
      ) : (
        <BannerAd
          key={nonce}
          unitId={AD_UNIT_BANNER}
          size={size}
          requestOptions={{ requestNonPersonalizedAdsOnly: true }}
          onAdFailedToLoad={onFail}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.rose50,
  },
  slot: {
    width: '100%',
    minHeight: 4,
  },
  hint: {
    fontSize: 11,
    color: colors.textLight,
    paddingVertical: 8,
  },
});
