import React, { useEffect } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui/AppText';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '../../context/ThemeContext';
import { ChatTheme } from '../../theme/chatThemes';
import { fontSizes } from '../../theme';

interface Props {
  /** How long the user has to undo, in ms. Must match the parent's commit timer. */
  durationMs: number;
  theme: ChatTheme;
  compact?: boolean;
  onUndo: () => void;
}

/**
 * Shown in place of the Skip/Continue bar for a few seconds after Skip.
 * The skip is only sent to the server when the countdown finishes, so Undo
 * keeps the chat exactly as it was. All animation runs on the UI thread.
 */
export default function SkipUndoSnackbar({ durationMs, theme, compact, onUndo }: Props) {
  const { colors } = useAppTheme();
  const remaining = useSharedValue(1);

  useEffect(() => {
    remaining.value = withTiming(0, { duration: durationMs, easing: Easing.linear });
    return () => cancelAnimation(remaining);
  }, [durationMs, remaining]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: remaining.value }],
  }));

  const dark = theme.mode === 'dark';
  const bg = dark ? '#f3f4f6' : '#1f2937';
  const fg = dark ? '#111827' : '#f9fafb';

  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(150)}
      style={[styles.wrap, compact && styles.wrapCompact]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.snack, compact && styles.snackCompact, { backgroundColor: bg }]}>
        <Text style={[styles.text, { color: fg }]} numberOfLines={1}>
          Skipping this chat…
        </Text>
        <TouchableOpacity
          onPress={onUndo}
          style={styles.undoBtn}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Undo skip"
        >
          <Text style={[styles.undoText, { color: dark ? colors.primary : colors.primaryLight }]}>UNDO</Text>
        </TouchableOpacity>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { backgroundColor: colors.primary }, barStyle]} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  wrapCompact: { paddingTop: 4, paddingBottom: 2 },
  snack: {
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 6,
    overflow: 'hidden',
  },
  snackCompact: { height: 38 },
  text: { flex: 1, fontSize: fontSizes.sm, fontWeight: '600' },
  undoBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  undoText: { fontSize: fontSizes.sm, fontWeight: '800', letterSpacing: 0.5 },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3 },
  fill: { height: 3, width: '100%', transformOrigin: 'left' },
});
