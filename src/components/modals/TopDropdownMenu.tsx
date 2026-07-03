import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Modal, Pressable } from 'react-native';
import { Trash2, ShieldAlert, Sparkles, AlertCircle } from 'lucide-react-native';

interface TopDropdownMenuProps {
  visible: boolean;
  onClose: () => void;
  onClearChat: () => void;
  onOpenPremium: () => void;
  onTriggerSafetyNotice: () => void;
}

export default function TopDropdownMenu({
  visible,
  onClose,
  onClearChat,
  onOpenPremium,
  onTriggerSafetyNotice
}: TopDropdownMenuProps) {
  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <View style={styles.dropdownCard}>
          
          <TouchableOpacity 
            style={styles.menuItem} 
            onPress={() => { onClose(); onOpenPremium(); }}
          >
            <Sparkles color="#f43f5e" size={16} />
            <Text style={[styles.menuText, styles.highlightText]}>Premium Upgrades</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.menuItem} 
            onPress={() => { onClose(); onTriggerSafetyNotice(); }}
          >
            <ShieldAlert color="#3b82f6" size={16} />
            <Text style={styles.menuText}>Safety Guidelines</Text>
          </TouchableOpacity>

          <View style={styles.divider} />

          <TouchableOpacity 
            style={styles.menuItem} 
            onPress={() => { onClose(); onClearChat(); }}
          >
            <Trash2 color="#ef4444" size={16} />
            <Text style={[styles.menuText, styles.dangerText]}>Clear Ephemeral Logs</Text>
          </TouchableOpacity>

        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  dropdownCard: {
    position: 'absolute',
    top: 60,
    right: 16,
    backgroundColor: '#172030',
    borderWidth: 1,
    borderColor: '#233148',
    borderRadius: 12,
    padding: 6,
    width: 210,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    gap: 10,
  },
  menuText: {
    fontSize: 13,
    color: '#9ca3af',
    fontWeight: '500',
  },
  highlightText: {
    color: '#f43f5e',
    fontWeight: '600',
  },
  dangerText: {
    color: '#ef4444',
  },
  divider: {
    height: 1,
    backgroundColor: '#233148',
    marginVertical: 4,
  },
});