import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { X } from 'lucide-react-native';
import { ChatMessage } from '../../types';
import { colors, spacing, radius } from '../../theme';

interface Props {
  visible: boolean;
  message: ChatMessage | null;
  onClose: () => void;
}

export default function MessageInfoModal({ visible, message, onClose }: Props) {
  if (!message) return null;

  const previewText = message.type === 'image' || message.type === 'view-once'
    ? 'Photo'
    : message.text;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <TouchableOpacity onPress={onClose} style={styles.close}>
            <X size={22} color={colors.textGray} />
          </TouchableOpacity>
          <Text style={styles.title}>Message info</Text>
          <View style={styles.bubble}>
            <Text style={styles.msgText}>{previewText}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Sent</Text>
            <Text style={styles.value}>{message.timestamp}</Text>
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

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: colors.white, borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl, padding: spacing.xl, paddingBottom: spacing.xxl,
  },
  close: { alignSelf: 'flex-end' },
  title: { fontSize: 18, fontWeight: '800', color: colors.textDark, marginBottom: spacing.md },
  bubble: {
    backgroundColor: colors.rose50, padding: spacing.md, borderRadius: radius.lg, marginBottom: spacing.lg,
  },
  msgText: { fontSize: 14, color: colors.textDark, lineHeight: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  label: { fontSize: 14, color: colors.textGray, fontWeight: '600' },
  value: { fontSize: 14, color: colors.textDark, fontWeight: '700' },
});
