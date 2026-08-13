import React, { useEffect, useState } from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Clock3 } from 'lucide-react-native';
import { colors, spacing, radius } from '../../theme';
import { BUTTON_GRADIENT } from '../../theme/buttons';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../../theme/chatThemes';

interface Props {
  visible: boolean;
  round: number;
  theme?: ChatTheme;
  onYes: () => void;
  onNo: () => void;
}

const MAX_EXTENSIONS = 2;

export default function ExtensionPromptModal({
  visible, round, theme = DEFAULT_CHAT_THEME, onYes, onNo,
}: Props) {
  const [busy, setBusy] = useState(false);
  // After accepting this prompt, how many extensions remain
  const remaining = Math.max(0, MAX_EXTENSIONS - (round + 1));
  const isDark = theme.mode === 'dark';

  useEffect(() => {
    if (!visible) setBusy(false);
  }, [visible]);

  const pressYes = () => {
    if (busy) return;
    setBusy(true);
    onYes();
  };

  const pressNo = () => {
    if (busy) return;
    setBusy(true);
    onNo();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={pressNo}>
      <View style={styles.overlay}>
        <View style={[
          styles.card,
          {
            backgroundColor: isDark ? theme.peerBubble : colors.white,
            borderColor: isDark ? theme.border : colors.rose200,
          },
        ]}>
          <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.iconWrap}>
            <Clock3 size={26} color="#fff" />
          </LinearGradient>
          <Text style={[styles.title, { color: theme.titleText }]}>Need more time?</Text>
          <Text style={[styles.sub, { color: theme.mutedText }]}>
            {round === 0
              ? 'Your first 90 seconds are up. Add 5 more minutes to keep chatting?'
              : `Extension ${round} of 2 is ending. Add another 5 minutes?`}
          </Text>
          <Text style={styles.hint}>
            {remaining > 0
              ? `${remaining} extension${remaining === 1 ? '' : 's'} left after this`
              : 'This is your last extension'}
          </Text>
          <View style={styles.row}>
            <TouchableOpacity
              style={[
                styles.noBtn,
                {
                  borderColor: colors.primary,
                  backgroundColor: isDark ? theme.bg : colors.card,
                  opacity: busy ? 0.55 : 1,
                },
              ]}
              onPress={pressNo}
              activeOpacity={0.85}
              disabled={busy}
            >
              <Text style={[styles.noText, { color: colors.primary }]}>Leave chat</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.yesWrap, busy && { opacity: 0.55 }]}
              onPress={pressYes}
              activeOpacity={0.9}
              disabled={busy}
            >
              <LinearGradient
                colors={[...BUTTON_GRADIENT]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.yesBtn}
              >
                <Text style={styles.yesText}>+5 minutes</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(15,23,42,0.65)',
    alignItems: 'center', justifyContent: 'center', padding: spacing.xl,
  },
  card: {
    width: '100%', maxWidth: 340,
    borderRadius: radius.xl, padding: spacing.xl, gap: spacing.sm,
    borderWidth: 1,
    alignItems: 'center',
  },
  iconWrap: {
    width: 56, height: 56, borderRadius: 28,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs,
  },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center' },
  sub: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  hint: { fontSize: 11, color: colors.primary, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md, width: '100%' },
  noBtn: {
    flex: 1, height: 52, borderRadius: radius.full,
    borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
  },
  noText: { fontSize: 14, fontWeight: '700' },
  yesWrap: { flex: 1 },
  yesBtn: {
    height: 52, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center',
  },
  yesText: { fontSize: 14, fontWeight: '800', color: '#fff' },
});
