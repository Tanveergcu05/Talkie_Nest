import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Clock3 } from 'lucide-react-native';
import { colors, spacing, radius } from '../../theme';

interface Props {
  visible: boolean;
  round: number;
  onYes: () => void;
  onNo: () => void;
}

export default function ExtensionPromptModal({ visible, round, onYes, onNo }: Props) {
  const remaining = Math.max(0, 2 - round);
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.iconWrap}>
            <Clock3 size={26} color="#fff" />
          </LinearGradient>
          <Text style={styles.title}>Need more time?</Text>
          <Text style={styles.sub}>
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
            <TouchableOpacity style={styles.noBtn} onPress={onNo} activeOpacity={0.85}>
              <Text style={styles.noText}>Leave chat</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.yesBtn} onPress={onYes} activeOpacity={0.9}>
              <Text style={styles.yesText}>+5 minutes</Text>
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
    width: '100%', maxWidth: 340, backgroundColor: colors.white,
    borderRadius: radius.xl, padding: spacing.xl, gap: spacing.sm,
    borderWidth: 1, borderColor: colors.rose200,
    alignItems: 'center',
  },
  iconWrap: {
    width: 56, height: 56, borderRadius: 28,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs,
  },
  title: { fontSize: 20, fontWeight: '800', color: colors.textDark, textAlign: 'center' },
  sub: { fontSize: 14, color: colors.textGray, lineHeight: 21, textAlign: 'center' },
  hint: { fontSize: 11, color: colors.primary, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md, width: '100%' },
  noBtn: {
    flex: 1, height: 48, borderRadius: radius.full,
    borderWidth: 1, borderColor: colors.rose200, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.rose50,
  },
  noText: { fontSize: 14, fontWeight: '700', color: colors.textGray },
  yesBtn: {
    flex: 1, height: 48, borderRadius: radius.full,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  yesText: { fontSize: 14, fontWeight: '800', color: '#fff' },
});
