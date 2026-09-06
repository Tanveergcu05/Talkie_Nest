import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Heart, X } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../../theme';
import { BUTTON_GRADIENT } from '../../theme/buttons';
import { ChatTheme } from '../../theme/chatThemes';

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

export default function ActionControlBar({
  isSafeZone, continueState, theme, compact, onSkip, onAgree,
}: Props) {
  if (isSafeZone) return null;

  return (
    <View style={[
      styles.bar,
      { backgroundColor: theme.header },
      compact && styles.barCompact,
    ]}>
      {!compact && continueState === 'peer_asked' && (
        <Text style={styles.promptText}>Would you like to continue chat?</Text>
      )}
      {!compact && continueState === 'waiting_peer' && (
        <Text style={styles.waitText}>Waiting for them to continue...</Text>
      )}
      <View style={styles.row}>
        <TouchableOpacity
          style={[
            styles.skipBtn,
            compact && styles.btnCompact,
            { backgroundColor: theme.bg, borderColor: colors.primary },
          ]}
          onPress={onSkip}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Skip this chat"
        >
          <X size={compact ? 14 : 16} color={colors.primary} strokeWidth={3} />
          <Text style={[styles.skipText, { color: colors.primary }]}>SKIP</Text>
        </TouchableOpacity>
        {continueState !== 'waiting_peer' && (
          <TouchableOpacity
            onPress={onAgree}
            activeOpacity={0.9}
            style={styles.agreeWrap}
            accessibilityRole="button"
            accessibilityLabel="Continue this chat"
          >
            <LinearGradient
              colors={[...BUTTON_GRADIENT]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.agreeBtn, compact && styles.btnCompact]}
            >
              <Heart size={compact ? 14 : 16} color="#fff" fill="#fff" />
              <Text style={styles.agreeText}>CONTINUE</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4,
  },
  barCompact: {
    paddingTop: 4, paddingBottom: 2,
  },
  promptText: {
    fontSize: 13, fontWeight: '700', color: colors.primary,
    textAlign: 'center', marginBottom: 8,
  },
  waitText: {
    fontSize: 12, fontWeight: '600', color: colors.textGray,
    textAlign: 'center', marginBottom: 8,
  },
  row: { flexDirection: 'row', gap: 12 },
  skipBtn: {
    flex: 1, height: 44, borderRadius: 999,
    borderWidth: 1.5,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  btnCompact: { height: 36, minHeight: 44 },
  skipText: { fontSize: 11, fontWeight: '700' },
  agreeWrap: { flex: 1 },
  agreeBtn: {
    height: 44, borderRadius: 999,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  agreeText: { fontSize: 11, fontWeight: '700', color: '#fff' },
});
