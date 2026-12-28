import React, { useMemo } from 'react';
import { Modal, View } from 'react-native';
import { HelpCircle } from 'lucide-react-native';
import { Text } from '../ui/AppText';
import GradientButton from '../ui/GradientButton';
import { useAppTheme } from '../../context/ThemeContext';
import { createStyles } from './styles';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function HowItWorksModal({
  visible, onClose,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <HelpCircle size={28} color={colors.accent} />
          <Text style={styles.modalTitle}>How it Works</Text>
          <View style={styles.stepsList}>
            {[
              'Tap Start Searching to meet someone in the Nest.',
              'Chat for 90 seconds — keep it simple and private.',
              'Like the chat? Tap Continue. If they do too, you keep the chat.',
              'You can talk to many people — old chats stay in Chats. Skip only ends that chat.',
            ].map((step, i) => (
              <View key={step} style={styles.stepRow}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </View>
          <GradientButton label="Got it" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
