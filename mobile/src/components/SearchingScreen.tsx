import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Compass, Radio } from 'lucide-react-native';
import { colors, spacing, radius, typography } from '../theme';
import GradientButton from './ui/GradientButton';

interface Props {
  onCancel: () => void;
  onMatched: () => void;
}

export default function SearchingScreen({ onCancel, onMatched }: Props) {
  const pulse1 = useRef(new Animated.Value(0)).current;
  const pulse2 = useRef(new Animated.Value(0)).current;
  const pulse3 = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const fadeIn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const makePulse = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 2000, easing: Easing.out(Easing.ease), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      );

    Animated.parallel([
      makePulse(pulse1, 0),
      makePulse(pulse2, 600),
      makePulse(pulse3, 1200),
      Animated.loop(
        Animated.timing(spin, { toValue: 1, duration: 8000, easing: Easing.linear, useNativeDriver: true }),
      ),
      Animated.timing(fadeIn, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]).start();

    const matchTimer = setTimeout(onMatched, 3200);
    return () => clearTimeout(matchTimer);
  }, [onMatched, pulse1, pulse2, pulse3, spin, fadeIn]);

  const spinInterpolate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const renderRing = (anim: Animated.Value, size: number) => {
    const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.4] });
    const opacity = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 0.3, 0] });
    return (
      <Animated.View
        style={[
          styles.ring,
          { width: size, height: size, borderRadius: size / 2, transform: [{ scale }], opacity },
        ]}
      />
    );
  };

  return (
    <LinearGradient colors={[colors.welcomeBgTop, colors.welcomeBgBottom]} style={styles.root}>
      <Animated.View style={[styles.content, { opacity: fadeIn }]}>
        <View style={styles.radarWrap}>
          {renderRing(pulse1, 220)}
          {renderRing(pulse2, 280)}
          {renderRing(pulse3, 340)}
          <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.compassCircle}>
            <Animated.View style={{ transform: [{ rotate: spinInterpolate }] }}>
              <Compass size={48} color="#fff" />
            </Animated.View>
            <View style={styles.liveBadge}>
              <Radio size={10} color={colors.emerald400} />
            </View>
          </LinearGradient>
        </View>

        <Text style={styles.title}>Scanning the Nest...</Text>
        <Text style={styles.subtitle}>Finding someone who shares your wavelength</Text>

        <View style={styles.statusRow}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>Encrypting match coordinates</Text>
        </View>

        <GradientButton label="Cancel Search" variant="outline" onPress={onCancel} style={styles.cancelBtn} />
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  content: { alignItems: 'center', width: '100%' },
  radarWrap: { width: 340, height: 340, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xl },
  ring: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(255,76,98,0.25)',
  },
  compassCircle: {
    width: 100, height: 100, borderRadius: 50,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  liveBadge: {
    position: 'absolute', bottom: 4, right: 4,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: colors.white,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { ...typography.title, color: colors.textDark, textAlign: 'center' },
  subtitle: { fontSize: 14, color: colors.textGray, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.xl },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  statusText: { fontSize: 12, color: colors.textGray, fontWeight: '600' },
  cancelBtn: { marginTop: spacing.xxl, width: '100%' },
});
