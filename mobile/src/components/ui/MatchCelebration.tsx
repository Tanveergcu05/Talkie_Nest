import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Heart } from 'lucide-react-native';
import { Text } from './AppText';
import { fontSizes, lightColors, MAX_FONT_SCALE } from '../../theme';
import { strings } from '../../i18n/strings';

/** Total on-screen time (report P2-15: ~600 ms). */
export const MATCH_CELEBRATION_MS = 600;

interface Props {
  /** Peer display name. */
  name: string;
  onDone: () => void;
}

/**
 * Short "It's a match!" burst drawn over the freshly opened chat.
 *
 * - Never blocks touches (pointerEvents="none"), so the chat is usable at once.
 * - Only opacity/transform on the native driver: smooth on 2-3 GB Android phones.
 * - Reduce Motion on: no animation, just the screen-reader announcement.
 */
export default function MatchCelebration({ name, onDone }: Props) {
  const progress = useRef(new Animated.Value(0)).current;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    let anim: Animated.CompositeAnimation | null = null;
    AccessibilityInfo.announceForAccessibility(strings.match.announce(name));
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          doneRef.current();
          return;
        }
        anim = Animated.sequence([
          Animated.timing(progress, {
            toValue: 1,
            duration: 220,
            easing: Easing.out(Easing.back(1.6)),
            useNativeDriver: true,
          }),
          Animated.delay(200),
          Animated.timing(progress, {
            toValue: 2,
            duration: MATCH_CELEBRATION_MS - 420,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
        ]);
        anim.start(() => {
          if (!cancelled) doneRef.current();
        });
      });
    return () => {
      cancelled = true;
      anim?.stop();
    };
    // Run once per mount; name is only read for the announcement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const opacity = progress.interpolate({ inputRange: [0, 0.6, 1, 2], outputRange: [0, 1, 1, 0] });
  const scale = progress.interpolate({ inputRange: [0, 1, 2], outputRange: [0.6, 1, 1.08] });
  const ringScale = progress.interpolate({ inputRange: [0, 1, 2], outputRange: [0.4, 1.2, 1.9] });
  const ringOpacity = progress.interpolate({ inputRange: [0, 1, 2], outputRange: [0.5, 0.35, 0] });

  return (
    <View style={styles.root} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.backdrop, { opacity }]} />
      <Animated.View style={[styles.ring, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]} />
      <Animated.View style={[styles.center, { opacity, transform: [{ scale }] }]}>
        <LinearGradient colors={[lightColors.primaryLight, lightColors.primary]} style={styles.heart}>
          <Heart size={40} color="#ffffff" fill="#ffffff" />
        </LinearGradient>
        <Text style={styles.title} maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {strings.match.celebrationTitle}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {strings.match.celebrationSubtitle(name)}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
    elevation: 50,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15,23,42,0.45)',
  },
  ring: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    borderWidth: 6,
    borderColor: lightColors.primary,
  },
  center: { alignItems: 'center', paddingHorizontal: 32 },
  heart: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: { fontSize: fontSizes.xxl, fontWeight: '800', color: '#ffffff', textAlign: 'center' },
  subtitle: { fontSize: fontSizes.md, fontWeight: '600', color: '#ffffff', marginTop: 4, textAlign: 'center' },
});
