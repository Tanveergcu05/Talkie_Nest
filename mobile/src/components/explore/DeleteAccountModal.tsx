import React, { useMemo, useState } from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { Text, TextInput } from '../ui/AppText';
import KeyboardModalBody from '../ui/KeyboardModalBody';
import GradientButton from '../ui/GradientButton';
import type { ShowDialog } from '../ui/AppDialog';
import { useAppTheme } from '../../context/ThemeContext';
import { SUPPORT_EMAIL } from '../../constants/links';
import { deleteAccount } from '../../services/authApi';
import { clearAllChatHistory } from '../../services/chatHistoryService';
import { clearLocalProfile } from '../../services/profileStorage';
import { toUserMessage } from '../../utils/userFacingError';
import { createStyles } from './styles';

interface Props {
  visible: boolean;
  userId?: string;
  onClose: () => void;
  onDeleted: () => void;
  showDialog: ShowDialog;
}

export default function DeleteAccountModal({
  visible, userId, onClose, onDeleted, showDialog,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const reset = () => {
    setDeletePassword('');
    setDeleteConfirmation('');
    setDeletingAccount(false);
  };

  const close = () => {
    reset();
    onClose();
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmation.trim().toUpperCase() !== 'DELETE') {
      showDialog('Confirmation required', 'Type DELETE in the confirmation field to permanently delete your account.', 'error');
      return;
    }
    if (!deletePassword) {
      showDialog('Password required', 'Enter your password to confirm account deletion.', 'error');
      return;
    }
    setDeletingAccount(true);
    try {
      await deleteAccount(deletePassword, 'DELETE');
      await clearAllChatHistory().catch(() => {});
      if (userId) await clearLocalProfile(userId).catch(() => {});
      reset();
      onDeleted();
    } catch (e: unknown) {
      const msg = toUserMessage(e, 'Could not delete your account. Please try again.');
      showDialog('Deletion failed', msg, 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardModalBody>
        <View style={styles.modalCard}>
          <Trash2 size={28} color={colors.red500} />
          <Text style={styles.modalTitle}>Delete Account?</Text>
          <Text style={styles.modalSub}>
            This permanently deletes your profile, coins, verification data, and chat history on our servers. This cannot be undone.
          </Text>
          <Text style={styles.deleteFieldLabel}>Password</Text>
          <TextInput
            value={deletePassword}
            onChangeText={setDeletePassword}
            placeholder="Your account password"
            placeholderTextColor={colors.textLight}
            style={styles.deleteInput}
            secureTextEntry
            autoCapitalize="none"
            editable={!deletingAccount}
          />
          <Text style={styles.deleteFieldLabel}>Type DELETE to confirm</Text>
          <TextInput
            value={deleteConfirmation}
            onChangeText={setDeleteConfirmation}
            placeholder="DELETE"
            placeholderTextColor={colors.textLight}
            style={styles.deleteInput}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!deletingAccount}
          />
          <Text style={styles.deleteSupportHint}>
            Need help? Email {SUPPORT_EMAIL}
          </Text>
          <View style={styles.modalActions}>
            <TouchableOpacity
              style={styles.modalCancel}
              onPress={close}
              disabled={deletingAccount}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <GradientButton
              label={deletingAccount ? 'Deleting...' : 'Delete Forever'}
              onPress={() => { void handleDeleteAccount(); }}
              style={{ flex: 1 }}
              disabled={deletingAccount}
            />
          </View>
        </View>
      </KeyboardModalBody>
    </Modal>
  );
}
