import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '../context/ThemeContext';
import { showAppDialog } from '../services/dialogService';
import { changePassword } from '../services/passwordApi';
import { fontSizes, radius, spacing } from '../theme';
import { PASSWORD_POLICY_HINT, sanitizePasswordInput, validatePassword } from '../utils/passwordPolicy';
import { toUserMessage } from '../utils/userFacingError';
import { PasswordInput } from './AuthScreens';
import { Text } from './ui/AppText';
import FieldError from './ui/FieldError';
import GradientButton from './ui/GradientButton';

export default function ChangePasswordModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useAppTheme();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    if (busy) return;
    setCurrent('');
    setNext('');
    setRepeat('');
    setError('');
    onClose();
  };

  const save = async () => {
    const problem = !current
      ? 'Enter your current password.'
      : validatePassword(next) ?? (next === repeat ? null : 'Both new passwords must be the same.');
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setBusy(true);
    try {
      await changePassword(current, next);
    } catch (err) {
      setError(toUserMessage(err, 'Could not change your password. Please try again.'));
      setBusy(false);
      return;
    }
    setBusy(false);
    setCurrent('');
    setNext('');
    setRepeat('');
    onClose();
    showAppDialog('Password changed', 'Every other phone was signed out.', undefined, 'success');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior="padding">
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.title, { color: colors.textDark }]}>Change password</Text>
          <PasswordInput value={current} onChangeText={setCurrent} placeholder="Current password" theme={colors} />
          <PasswordInput
            isNew
            value={next}
            onChangeText={(t) => setNext(sanitizePasswordInput(t))}
            placeholder="New password"
            theme={colors}
          />
          <PasswordInput
            isNew
            value={repeat}
            onChangeText={(t) => setRepeat(sanitizePasswordInput(t))}
            placeholder="Repeat new password"
            theme={colors}
          />
          <Text style={[styles.hint, { color: colors.textGray }]}>{PASSWORD_POLICY_HINT}</Text>
          <FieldError message={error} />
          <GradientButton label={busy ? 'Saving…' : 'Save password'} onPress={() => { void save(); }} disabled={busy} />
          <TouchableOpacity onPress={close} disabled={busy} style={styles.cancel} accessibilityRole="button">
            <Text style={{ color: colors.textGray, fontSize: fontSizes.sm }}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: spacing.xl, backgroundColor: 'rgba(0,0,0,0.5)' },
  card: { borderRadius: radius.xl, padding: spacing.xl, gap: spacing.md },
  title: { fontSize: fontSizes.lg, fontWeight: '800', textAlign: 'center' },
  hint: { fontSize: fontSizes.xs, lineHeight: 16 },
  cancel: { alignItems: 'center', padding: spacing.sm },
});
