import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { GradientAvatar } from './GradientAvatar';
import { fontSizes, MAX_FONT_SCALE } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { strings } from '../../i18n/strings';

/** Total on-screen time: long enough to see both people, short enough not to cost chat time. */
export const MATCH_CELEBRATION_MS = 1200;

interface Person { id?: string; name?: string; uri?: string }

interface Props {
  /** Peer display name. */
  name: string;
  me: Person;
  peer: Person;
  onDone: () => void;
}

/**
 * The two people meet: a short "It's a match!" moment drawn over the freshly opened chat.
 *
 * - Never blocks touches (pointerEvents="none"), so the chat is usable at once.
 * - Only opacity/transform on the native driver: smooth on 2-3 GB Android phones.
 * - Reduce Motion on: no animation, just the screen-reader announcement.
 */
export default function MatchCelebration({ name, me, peer, onDone }: Props) {
  const { colors } = useAppTheme();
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
            duration: 320,
            easing: Easing.out(Easing.back(1.1)),
            useNativeDriver: true,
          }),
          Animated.delay(520),
          Animated.timing(progress, {
            toValue: 2,
            duration: MATCH_CELEBRATION_MS - 840,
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
  const backdropOpacity = progress.interpolate({ inputRange: [0, 0.6, 1, 2], outputRange: [0, 0.94, 0.94, 0] });
  const meetLeft = progress.interpolate({ inputRange: [0, 1, 2], outputRange: [-90, 0, 0] });
  const meetRight = progress.interpolate({ inputRange: [0, 1, 2], outputRange: [90, 0, 0] });

  return (
    <View style={styles.root} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Animated.View style={[styles.backdrop, { backgroundColor: colors.welcomeBgMid, opacity: backdropOpacity }]} />
      <Animated.View style={[styles.center, { opacity }]}>
        <View style={styles.pair}>
          <Animated.View style={[styles.face, styles.faceLeft, { backgroundColor: colors.welcomeBgMid }, { transform: [{ translateX: meetLeft }] }]}>
            <GradientAvatar {...me} size={104} />
          </Animated.View>
          <Animated.View style={[styles.face, { backgroundColor: colors.welcomeBgMid }, { transform: [{ translateX: meetRight }] }]}>
            <GradientAvatar {...peer} size={104} />
          </Animated.View>
        </View>
        <Text style={[styles.title, { color: colors.textDark }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {strings.match.celebrationTitle}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textGray }]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>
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
  },
  center: { alignItems: 'center', paddingHorizontal: 32 },
  pair: { flexDirection: 'row', marginBottom: 24 },
  face: { padding: 4, borderRadius: 56 },
  faceLeft: { marginRight: -20, zIndex: 1 },
  title: { fontSize: fontSizes.xxl, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: fontSizes.md, marginTop: 4, textAlign: 'center' },
});
