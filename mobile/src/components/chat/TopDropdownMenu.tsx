import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Pressable } from 'react-native';
import { ShieldAlert, Ban } from 'lucide-react-native';

interface Props {
  visible: boolean;
  onClose: () => void;
  onReport: () => void;
  onBlock: () => void;
}

export default function TopDropdownMenu({
  visible,
  onClose,
  onReport,
  onBlock,
}: Props) {
  if (!visible) return null;

  return (
    <>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.menu}>
        <TouchableOpacity
          style={styles.item}
          onPress={() => { onReport(); onClose(); }}
        >
          <ShieldAlert size={14} color="#f87171" />
          <Text style={[styles.itemText, styles.reportText]}>Report</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.item}
          onPress={() => { onBlock(); onClose(); }}
        >
          <Ban size={14} color="#9ca3af" />
          <Text style={styles.itemText}>Block</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    zIndex: 90,
    backgroundColor: 'transparent',
  },
  menu: {
    position: 'absolute', top: 52, right: 12, width: 180,
    backgroundColor: '#121926', borderRadius: 16,
    borderWidth: 1, borderColor: '#374151', padding: 8, zIndex: 100,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3, shadowRadius: 16, elevation: 10,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12 },
  itemText: { fontSize: 12, color: '#e5e7eb', fontWeight: '600' },
  reportText: { color: '#f87171' },
});
