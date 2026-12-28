import React from 'react';
import { View, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../ui/AppText';
import { strings } from '../../i18n/strings';
import { X } from 'lucide-react-native';
import { ChatMessage } from '../../types';
import { spacing, radius, themedStyles, type AppColorPalette, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { readableText } from '../../utils/chatConstants';
import { messageTime } from './MessageBubble';

interface Props {
  visible: boolean;
  message: ChatMessage | null;
  onClose: () => void;
}

export default function MessageInfoModal({ visible, message, onClose }: Props) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const insets = useSafeAreaInsets();
  if (!message) return null;

  const previewText = message.type === 'image' || message.type === 'view-once'
    ? 'Photo'
    : readableText(message.text);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { paddingBottom: insets.bottom + spacing.xxl }]}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.close}
            hitSlop={11}
            accessibilityRole="button"
            accessibilityLabel={strings.a11y.closeMessageInfo}
          >
            <X size={22} color={colors.textGray} />
          </TouchableOpacity>
          <Text style={styles.title}>Message info</Text>
          <View style={styles.bubble}>
            <Text style={styles.msgText}>{previewText}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Sent</Text>
            <Text style={styles.value}>{messageTime(message)}</Text>
          </View>
          {message.readAt && (
            <View style={styles.row}>
              <Text style={styles.label}>Opened</Text>
              <Text style={styles.value}>{message.readAt}</Text>
            </View>
          )}
          {message.type === 'view-once' && (
            <View style={styles.row}>
              <Text style={styles.label}>Type</Text>
              <Text style={styles.value}>View once</Text>
            </View>
          )}
          {message.type === 'image' && (
            <View style={styles.row}>
              <Text style={styles.label}>Type</Text>
              <Text style={styles.value}>Photo</Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: colors.modalBg, borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl, padding: spacing.xl, paddingBottom: spacing.xxl,
  },
  close: { alignSelf: 'flex-end' },
  title: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.modalText, marginBottom: spacing.md },
  bubble: {
    backgroundColor: colors.rose50, padding: spacing.md, borderRadius: radius.lg, marginBottom: spacing.lg,
  },
  msgText: { fontSize: fontSizes.sm, color: colors.modalText, lineHeight: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  label: { fontSize: fontSizes.sm, color: colors.textGray, fontWeight: '600' },
  value: { fontSize: fontSizes.sm, color: colors.modalText, fontWeight: '700' },
}));
