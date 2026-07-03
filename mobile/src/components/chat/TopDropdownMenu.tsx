import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Eye, Trash2, ShieldAlert, X } from 'lucide-react-native';
import { colors } from '../../theme';

interface Props {
  visible: boolean;
  onViewOnce: () => void;
  onDeleteMe: () => void;
  onDeleteEveryone: () => void;
  onReport: () => void;
}

export default function TopDropdownMenu({
  visible,
  onViewOnce,
  onDeleteMe,
  onDeleteEveryone,
  onReport,
}: Props) {
  if (!visible) return null;

  return (
    <View style={styles.menu}>
      <TouchableOpacity style={styles.item} onPress={onViewOnce}>
        <Eye size={14} color={colors.primary} />
        <Text style={styles.itemText}>Trigger View Once Media</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={onDeleteMe}>
        <Trash2 size={14} color={colors.textGray} />
        <Text style={styles.itemText}>Delete Chat for Me</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={onDeleteEveryone}>
        <ShieldAlert size={14} color={colors.red500} />
        <Text style={styles.itemText}>Delete for Everyone</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.item} onPress={onReport}>
        <X size={14} color={colors.textGray} />
        <Text style={styles.itemText}>Report & Disconnect</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute', top: 52, right: 12, width: 210,
    backgroundColor: colors.darkCard, borderRadius: 16,
    borderWidth: 1, borderColor: '#374151', padding: 8, zIndex: 100,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3, shadowRadius: 16, elevation: 10,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12 },
  itemText: { fontSize: 11, color: '#e5e7eb' },
});
