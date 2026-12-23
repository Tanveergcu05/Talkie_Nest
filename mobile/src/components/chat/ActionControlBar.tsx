import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui/AppText';
import { Heart } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { themedStyles, type AppColorPalette, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { BUTTON_GRADIENT } from '../../theme/buttons';
import { ChatTheme } from '../../theme/chatThemes';
import TypingDots from './TypingDots';

export type ContinueState = 'idle' | 'waiting_peer' | 'peer_asked';

interface Props {
  isSafeZone: boolean;
  continueState: ContinueState;
  theme: ChatTheme;
  /** Tighter layout when the keyboard is open. */
  compact?: boolean;
  onSkip: () => void;
  onAgree: () => void;
}

/**
 * Continue is the primary action (gradient, wider); Skip is a quiet ghost
 * button so it is not tapped by accident. While waiting for the peer, the
 * Continue slot turns into an animated "Waiting for them" pill.
 */
export default function ActionControlBar({
  isSafeZone, continueState, theme, compact, onSkip, onAgree,
}: Props) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  if (isSafeZone) return null;

  return (
    <View style={[
      styles.bar,
      { backgroundColor: theme.header },
      compact && styles.barCompact,
    ]}>
      {!compact && continueState === 'peer_asked' && (
        <Text style={[styles.promptText, { color: theme.titleText }]}>They want to keep chatting. Continue?</Text>
      )}
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.skipBtn, { backgroundColor: theme.border }, compact && styles.btnCompact]}
          onPress={onSkip}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel="Skip this chat"
          hitSlop={{ top: 6, bottom: 6 }}
        >
          <Text style={[styles.skipText, { color: theme.titleText }]}>Skip</Text>
        </TouchableOpacity>

        {continueState === 'waiting_peer' ? (
          <View
            style={[
              styles.waitPill,
              compact && styles.btnCompact,
              { backgroundColor: theme.bg, borderColor: theme.border },
            ]}
            accessible
            accessibilityRole="text"
            accessibilityLabel="Waiting for them to continue"
          >
            <Text style={[styles.waitText, { color: theme.mutedText }]} numberOfLines={1}>
              Waiting for them
            </Text>
            <TypingDots color={theme.mutedText} size={compact ? 5 : 6} />
          </View>
        ) : (
          <TouchableOpacity
            onPress={onAgree}
            activeOpacity={0.9}
            style={styles.agreeWrap}
            accessibilityRole="button"
            accessibilityLabel="Continue chatting"
          >
            <LinearGradient
              colors={[...BUTTON_GRADIENT]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.agreeBtn, compact && styles.btnCompact]}
            >
              <Heart size={compact ? 15 : 18} color={colors.onPrimary} fill={colors.onPrimary} />
              <Text style={[styles.agreeText, compact && styles.agreeTextCompact]}>Continue</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  bar: {
    paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4,
  },
  barCompact: {
    paddingTop: 4, paddingBottom: 2,
  },
  promptText: {
    fontSize: fontSizes.sm, fontWeight: '700',
    textAlign: 'center', marginBottom: 8,
  },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  skipBtn: {
    flex: 1, height: 48, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center',
  },
  btnCompact: { height: 38 },
  skipText: { fontSize: fontSizes.sm, fontWeight: '600' },
  agreeWrap: { flex: 2 },
  agreeBtn: {
    height: 48, borderRadius: 999,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  agreeText: { fontSize: fontSizes.md, fontWeight: '800', color: colors.onPrimary, letterSpacing: 0.3 },
  agreeTextCompact: { fontSize: fontSizes.sm },
  waitPill: {
    flex: 2, height: 48, borderRadius: 999, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 12,
  },
  waitText: { fontSize: fontSizes.sm, fontWeight: '600', flexShrink: 1 },
}));
