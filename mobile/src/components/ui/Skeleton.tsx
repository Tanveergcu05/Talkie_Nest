import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { radius, spacing } from '../../theme';

/**
 * Loading placeholders (report P1-13).
 *
 * One Animated opacity loop per skeleton group, run on the native driver, so a
 * whole list of placeholders costs a single animation — safe on 2-3 GB Android
 * phones. Blocks are plain Views; the <SkeletonGroup> wrapper does the pulse.
 */

function usePulse(): Animated.Value {
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return pulse;
}

export function SkeletonGroup({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const pulse = usePulse();
  return (
    <Animated.View
      style={[style, { opacity: pulse }]}
      accessible
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
    >
      {children}
    </Animated.View>
  );
}

/** A grey rounded block. Render inside a <SkeletonGroup> to get the pulse. */
export function SkeletonBlock({
  width, height, round = false, style,
}: {
  width: ViewStyle['width'];
  height: number;
  round?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { isDark } = useAppTheme();
  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius: round ? height / 2 : radius.sm,
          backgroundColor: isDark ? '#243042' : '#ece7ea',
        },
        style,
      ]}
    />
  );
}

/** Placeholder rows shaped like the Chats list (avatar, name, preview, time). */
export function ChatListSkeleton({ rows = 5 }: { rows?: number }) {
  const { colors } = useAppTheme();
  return (
    <SkeletonGroup>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={[styles.chatRow, { backgroundColor: colors.card }]}>
          <SkeletonBlock width={44} height={44} round />
          <View style={styles.chatText}>
            <SkeletonBlock width="45%" height={14} />
            <SkeletonBlock width="75%" height={12} style={styles.gapTop} />
          </View>
          <SkeletonBlock width={36} height={10} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** Placeholder for the Profile tab body while /me loads. */
export function ProfileSkeleton() {
  const { colors } = useAppTheme();
  return (
    <SkeletonGroup>
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.profileHeader}>
          <SkeletonBlock width={72} height={72} round />
          <View style={styles.chatText}>
            <SkeletonBlock width="60%" height={18} />
            <SkeletonBlock width="40%" height={12} style={styles.gapTop} />
          </View>
        </View>
        <View style={styles.chips}>
          <SkeletonBlock width={64} height={24} round />
          <SkeletonBlock width={80} height={24} round />
          <SkeletonBlock width={56} height={24} round />
        </View>
      </View>
      {Array.from({ length: 3 }, (_, i) => (
        <View key={i} style={[styles.rowCard, { backgroundColor: colors.card }]}>
          <SkeletonBlock width={32} height={32} round />
          <SkeletonBlock width="50%" height={14} />
        </View>
      ))}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  chatRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingVertical: spacing.md, paddingHorizontal: spacing.md,
    marginBottom: spacing.sm, borderRadius: radius.lg,
  },
  chatText: { flex: 1, minWidth: 0 },
  gapTop: { marginTop: spacing.sm },
  card: { borderRadius: radius.xl, padding: spacing.lg, marginBottom: spacing.md },
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  rowCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.sm,
  },
});
