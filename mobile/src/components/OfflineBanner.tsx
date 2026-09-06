import React, { useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet, View } from 'react-native';
import { WifiOff } from 'lucide-react-native';
import { useNetwork } from '../context/NetworkContext';
import { spacing } from '../theme';

/**
 * WhatsApp-style thin bar — app stays usable; only signals waiting for network.
 */
export default function OfflineBanner() {
  const { isOnline, ready } = useNetwork();
  const height = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!ready) return;
    const show = !isOnline;
    const anim = Animated.parallel([
      Animated.timing(height, {
        toValue: show ? 34 : 0,
        duration: 220,
        useNativeDriver: false,
      }),
      Animated.timing(opacity, {
        toValue: show ? 1 : 0,
        duration: 200,
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [isOnline, ready, height, opacity]);

  if (ready && isOnline) {
    // Keep animated collapse mounted briefly via height
  }

  return (
    <Animated.View style={[styles.wrap, { height, opacity }]}>
      <View style={styles.inner}>
        <WifiOff size={14} color="#fff" />
        <Text style={styles.text}>You’re offline — messages will send when you’re back</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#374151',
    width: '100%',
  },
  inner: {
    flex: 1,
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
  },
  text: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});
