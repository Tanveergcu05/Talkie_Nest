import React, { useMemo } from 'react';
import { Modal, TouchableOpacity, View } from 'react-native';
import { LogOut } from 'lucide-react-native';
import { Text } from '../ui/AppText';
import GradientButton from '../ui/GradientButton';
import { useAppTheme } from '../../context/ThemeContext';
import { createStyles } from './styles';

interface Props {
  visible: boolean;
  onClose: () => void;
  onLogout: () => void;
}

export default function LogoutModal({
  visible, onClose, onLogout,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <LogOut size={28} color={colors.red400} />
          <Text style={styles.modalTitle}>Logout?</Text>
          <Text style={styles.modalSub}>Your profile will be cleared from this device.</Text>
          <View style={styles.modalActions}>
            <TouchableOpacity style={styles.modalCancel} onPress={onClose}>
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <GradientButton label="Logout" onPress={onLogout} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
