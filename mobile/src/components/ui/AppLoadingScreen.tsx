import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';
import { Text } from './AppText';
import { LinearGradient } from 'expo-linear-gradient';
import { spacing, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import AppBrandLogo from './AppBrandLogo';

interface Props {
  message?: string;
}

/**
 * Single branded boot / loading surface — used for app launch and chat lazy-load
 * so every device shows the same professional experience (no plain white / random spinner).
 */
export default function AppLoadingScreen({ message = 'Getting ready…' }: Props) {
  const { colors } = useAppTheme();
  const progress = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const bar = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: 0,
          useNativeDriver: false,
        }),
      ]),
    );
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    bar.start();
    glow.start();
    return () => {
      bar.stop();
      glow.stop();
    };
  }, [progress, pulse]);

  const barWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['12%', '92%'],
  });

  return (
    <LinearGradient
      colors={[colors.welcomeBgTop, colors.welcomeBgMid, colors.welcomeBgBottom]}
      style={styles.root}
    >
      <Animated.View style={[styles.logoWrap, { opacity: pulse }]}>
        <AppBrandLogo variant="full" width={168} />
      </Animated.View>
      <Text style={[styles.tagline, { color: colors.textGray }]}>Talk freely. Nest safely.</Text>
      <View style={[styles.track, { backgroundColor: colors.rose200 }]}>
        <Animated.View style={[styles.fill, { width: barWidth, backgroundColor: colors.primary }]} />
      </View>
      <Text style={[styles.message, { color: colors.textLight }]}>{message}</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  logoWrap: {
    marginBottom: spacing.md,
  },
  tagline: {
    fontSize: fontSizes.sm,
    fontWeight: '600',
    marginBottom: spacing.xl,
    letterSpacing: 0.2,
  },
  track: {
    width: '58%',
    maxWidth: 220,
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  message: {
    marginTop: spacing.md,
    fontSize: fontSizes.sm,
    fontWeight: '600',
  },
});
