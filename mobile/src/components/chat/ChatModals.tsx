import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Heart, Camera, Coins, Trash2 } from 'lucide-react-native';
import { colors } from '../../theme';
import GradientButton from '../ui/GradientButton';

export function ViewOnceModal({
  visible,
  modalTimer,
  friendDisplayId,
}: {
  visible: boolean;
  modalTimer: number;
  friendDisplayId: string;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.viewOnceOverlay}>
        <Text style={styles.viewOnceTimer}>Disappearing in {modalTimer}s</Text>
        <LinearGradient colors={['#581c87', '#881337']} style={styles.viewOnceImage}>
          <Heart size={64} color={colors.primary} fill="rgba(244,63,94,0.3)" />
          <Text style={styles.viewOnceGreet}>Hello from {friendDisplayId}!</Text>
          <Text style={styles.viewOnceQuote}>"Secure memories, never saved."</Text>
        </LinearGradient>
      </View>
    </Modal>
  );
}

export function CameraModal({
  visible,
  coinBalance,
  onClose,
  onLoadCoins,
}: {
  visible: boolean;
  coinBalance: number;
  onClose: () => void;
  onLoadCoins: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalCenter}>
        <View style={styles.modalCard}>
          <LinearGradient colors={[colors.primary, colors.orange400]} style={styles.modalIcon}>
            <Camera size={32} color="#fff" />
          </LinearGradient>
          <Text style={styles.modalTitle}>Premium Feature</Text>
          <Text style={styles.modalSub}>Load coin balance to enable ephemeral picture streams!</Text>
          <View style={styles.coinRow}>
            <Coins size={18} color={colors.yellow400} />
            <Text style={styles.coinRowText}>{coinBalance} Coins</Text>
          </View>
          <GradientButton label="Load Coin Balance (+500)" onPress={onLoadCoins} />
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export function DeleteModal({
  visible,
  deleteType,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  deleteType: 'me' | 'everyone' | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalCenter}>
        <View style={styles.deleteCard}>
          <Trash2 size={28} color={colors.red400} />
          <Text style={styles.modalTitle}>
            {deleteType === 'everyone' ? 'Delete for Everyone?' : 'Delete Chat for Me?'}
          </Text>
          <View style={styles.deleteActions}>
            <TouchableOpacity style={styles.deleteCancel} onPress={onClose}>
              <Text style={styles.deleteCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onConfirm} style={{ flex: 1 }}>
              <LinearGradient colors={['#dc2626', '#f43f5e']} style={styles.deleteConfirm}>
                <Text style={styles.deleteConfirmText}>Confirm</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewOnceOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.95)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  viewOnceTimer: {
    position: 'absolute', top: 48, right: 24,
    color: colors.primary, fontSize: 12, fontWeight: '700',
  },
  viewOnceImage: {
    width: 280, height: 280, borderRadius: 32,
    alignItems: 'center', justifyContent: 'center', gap: 8,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
  },
  viewOnceGreet: { fontSize: 14, fontWeight: '600', color: '#fecdd3' },
  viewOnceQuote: { fontSize: 11, color: colors.textGray },
  modalCenter: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  modalCard: {
    backgroundColor: colors.darkCard, borderRadius: 32, padding: 24,
    width: '100%', maxWidth: 360, alignItems: 'center', gap: 12,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
  },
  modalIcon: { width: 64, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#f3f4f6', textAlign: 'center' },
  modalSub: { fontSize: 12, color: colors.textGray, textAlign: 'center', lineHeight: 18 },
  coinRow: {
    flexDirection: 'row', gap: 8, backgroundColor: '#1a2333',
    padding: 14, borderRadius: 16, width: '100%', justifyContent: 'center',
  },
  coinRowText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  closeBtn: { marginTop: 4 },
  closeText: { color: colors.textGray, fontSize: 12 },
  deleteCard: {
    backgroundColor: colors.darkCard, borderRadius: 24, padding: 24,
    width: '100%', maxWidth: 360, alignItems: 'center', gap: 16,
    borderWidth: 1, borderColor: '#374151',
  },
  deleteActions: { flexDirection: 'row', gap: 12, width: '100%' },
  deleteCancel: {
    flex: 1, height: 44, backgroundColor: '#374151',
    borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  deleteCancelText: { color: colors.textGray, fontWeight: '700', fontSize: 12 },
  deleteConfirm: {
    height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
  },
  deleteConfirmText: { color: '#fff', fontWeight: '700', fontSize: 12 },
});
