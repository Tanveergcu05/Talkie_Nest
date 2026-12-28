import React, { useEffect, useState } from 'react';
import { View, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui/AppText';
import { LinearGradient } from 'expo-linear-gradient';
import { Clock3 } from 'lucide-react-native';
import { spacing, radius, themedStyles, type AppColorPalette, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { BUTTON_GRADIENT } from '../../theme/buttons';

interface Props {
  visible: boolean;
  round: number;
  /** This person pressed Continue, and the other one has not answered yet. */
  waitingForPeer?: boolean;
  /** The other one pressed Continue: keeping the chat needs no more time. */
  peerAsked?: boolean;
  onKeep: () => void;
  onYes: () => void;
  onNo: () => void;
}

const MAX_EXTENSIONS = 2;

export default function ExtensionPromptModal({
  visible, round, waitingForPeer, peerAsked, onKeep, onYes, onNo,
}: Props) {
  const [busy, setBusy] = useState(false);
  // After accepting this prompt, how many extensions remain
  const remaining = Math.max(0, MAX_EXTENSIONS - (round + 1));
  const { colors } = useAppTheme();
  const styles = createStyles(colors);

  useEffect(() => {
    if (!visible) setBusy(false);
  }, [visible]);

  const pressYes = () => {
    if (busy) return;
    setBusy(true);
    if (peerAsked) onKeep();
    else onYes();
  };

  const pressNo = () => {
    if (busy) return;
    setBusy(true);
    onNo();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={pressNo}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Clock3 size={26} color={colors.accent} />
          </View>
          <Text style={styles.title}>{peerAsked ? 'Keep this chat?' : 'Need more time?'}</Text>
          <Text style={styles.sub}>
            {peerAsked
              ? 'They want to keep chatting. Continue, and you both keep this chat without a timer.'
              : waitingForPeer
                ? 'They have not answered your Continue yet. Add 5 minutes so they can?'
                : round === 0
                  ? 'Your first 90 seconds are up. Add 5 more minutes to keep chatting?'
                  : `Extension ${round} of 2 is ending. Add another 5 minutes?`}
          </Text>
          {!peerAsked && (
            <Text style={styles.hint}>
              {remaining > 0
                ? `${remaining} extension${remaining === 1 ? '' : 's'} left after this`
                : 'This is your last extension'}
            </Text>
          )}
          <View style={styles.row}>
            <TouchableOpacity
              style={[
                styles.noBtn,
                busy && styles.busy,
              ]}
              onPress={pressNo}
              activeOpacity={0.85}
              disabled={busy}
            >
              <Text style={styles.noText}>Leave chat</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.yesWrap, busy && styles.busy]}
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
                <Text style={styles.yesText}>{peerAsked ? 'Continue' : '+5 minutes'}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: colors.overlay,
    alignItems: 'center', justifyContent: 'center', padding: spacing.xl,
  },
  card: {
    width: '100%', maxWidth: 340,
    borderRadius: radius.xl, padding: spacing.xl, gap: spacing.sm,
    borderWidth: 1,
    alignItems: 'center',
    backgroundColor: colors.modalBg,
    borderColor: colors.modalBorder,
  },
  iconWrap: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.mutedBg,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs,
  },
  title: { fontSize: fontSizes.lg, fontWeight: '800', textAlign: 'center', color: colors.modalText },
  sub: { fontSize: fontSizes.sm, lineHeight: 21, textAlign: 'center', color: colors.textGray },
  hint: { fontSize: fontSizes.xs, color: colors.textGray, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md, width: '100%' },
  noBtn: {
    flex: 1, height: 52, borderRadius: radius.full,
    borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
    borderColor: colors.rose200, backgroundColor: colors.inputBg,
  },
  busy: { opacity: 0.55 },
  noText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textDark },
  yesWrap: { flex: 1 },
  yesBtn: {
    height: 52, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center',
  },
  yesText: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.onPrimary },
}));
