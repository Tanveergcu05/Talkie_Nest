import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from './ui/AppText';
import { WifiOff } from 'lucide-react-native';
import { useNetwork } from '../context/NetworkContext';
import { isSocketConnected, offSocket, onSocket } from '../services/socketService';
import { spacing, fontSizes } from '../theme';

/**
 * WhatsApp-style thin bar — app stays usable; only signals waiting for network.
 */
export default function OfflineBanner() {
  const network = useNetwork();
  const { ready } = network;
  const [connected, setConnected] = useState(isSocketConnected);
  useEffect(() => {
    const update = () => setConnected(isSocketConnected());
    onSocket('connect', update);
    onSocket('disconnect', update);
    return () => {
      offSocket('connect', update);
      offSocket('disconnect', update);
    };
  }, []);
  // Android can call a Wi-Fi "no internet" while the app's own server answers fine.
  const isOnline = network.isOnline || connected;
  const height = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!ready) return;
    const show = !isOnline;
    Animated.parallel([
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
    ]).start();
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
    fontSize: fontSizes.xs,
    fontWeight: '600',
  },
});
