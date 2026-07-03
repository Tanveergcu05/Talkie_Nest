import React from 'react';
import {
  View, Text, TouchableOpacity, TextInput, StyleSheet, Alert,
} from 'react-native';
import {
  Plus, Camera, Send, Sparkles, Mic, MapPin, Gift, Gamepad2,
} from 'lucide-react-native';
import { colors } from '../../theme';
import { TRUTH_DARES, ICEBREAKERS } from '../../utils/chatConstants';

interface Props {
  inputText: string;
  errorMessage: string;
  showPlusMenu: boolean;
  coinBalance: number;
  canSend: boolean;
  onChangeText: (text: string) => void;
  onTogglePlusMenu: () => void;
  onSend: () => void;
  onOpenCamera: () => void;
  onSendSpecial: (prefix: string, payload: string) => void;
  onUseIcebreaker: (text: string) => void;
}

export default function ChatInputBar({
  inputText,
  errorMessage,
  showPlusMenu,
  coinBalance,
  canSend,
  onChangeText,
  onTogglePlusMenu,
  onSend,
  onOpenCamera,
  onSendSpecial,
  onUseIcebreaker,
}: Props) {
  return (
    <View style={styles.bar}>
      {showPlusMenu && (
        <View style={styles.plusMenu}>
          <View style={styles.plusHeader}>
            <Sparkles size={14} color={colors.primary} />
            <Text style={styles.plusTitle}>Premium Ephemeral Tools</Text>
            <Text style={styles.plusCoins}>{coinBalance} Sikka</Text>
          </View>
          <View style={styles.plusGrid}>
            <TouchableOpacity style={styles.plusItem} onPress={() => onSendSpecial('[AUDIO]', 'Ephemeral Voice (0:04)')}>
              <Mic size={16} color={colors.yellow400} />
              <Text style={styles.plusItemText}>Voice</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.plusItem} onPress={() => onSendSpecial('[LOCATION]', 'Secure Signal Node')}>
              <MapPin size={16} color="#22d3ee" />
              <Text style={styles.plusItemText}>Location</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.plusItem}
              onPress={() => onSendSpecial('[GAME]', TRUTH_DARES[Math.floor(Math.random() * TRUTH_DARES.length)])}
            >
              <Gamepad2 size={16} color="#a78bfa" />
              <Text style={styles.plusItemText}>Game</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.plusItem}
              onPress={() => {
                if (coinBalance >= 50) onSendSpecial('[GIFT]', 'Sent you 50 Sikka!');
                else Alert.alert('Low balance', 'Please recharge Sikka coins first.');
              }}
            >
              <Gift size={16} color={colors.yellow400} />
              <Text style={styles.plusItemText}>Sikka</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.icebreakerBtn}
            onPress={() => onUseIcebreaker(ICEBREAKERS[Math.floor(Math.random() * ICEBREAKERS.length)])}
          >
            <Text style={styles.icebreakerText}>Use Quick Icebreaker</Text>
          </TouchableOpacity>
        </View>
      )}

      {errorMessage ? <Text style={styles.errorBanner}>{errorMessage}</Text> : null}

      <View style={styles.inputRow}>
        <TouchableOpacity
          style={[styles.plusBtn, showPlusMenu && styles.plusBtnActive]}
          onPress={onTogglePlusMenu}
        >
          <Plus size={20} color={showPlusMenu ? colors.primary : colors.textGray} />
        </TouchableOpacity>
        <View style={styles.textInputWrap}>
          <TextInput
            value={inputText}
            onChangeText={onChangeText}
            placeholder="Paighaam likhain..."
            placeholderTextColor="#6b7280"
            style={styles.textInput}
            onSubmitEditing={onSend}
            returnKeyType="send"
          />
          <TouchableOpacity style={styles.cameraBtn} onPress={onOpenCamera}>
            <Camera size={18} color={colors.primary} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
          onPress={onSend}
          disabled={!canSend}
        >
          <Send size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.chatHeader, borderTopWidth: 1,
    borderTopColor: colors.chatBorder, padding: 12,
  },
  plusMenu: {
    backgroundColor: '#172030', borderRadius: 16, padding: 14,
    marginBottom: 8, borderWidth: 1, borderColor: '#233148',
  },
  plusHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  plusTitle: { fontSize: 11, fontWeight: '700', color: '#e5e7eb', flex: 1 },
  plusCoins: { fontSize: 10, color: colors.textGray },
  plusGrid: { flexDirection: 'row', justifyContent: 'space-between' },
  plusItem: {
    alignItems: 'center', gap: 4, padding: 8,
    backgroundColor: '#1b2539', borderRadius: 12, width: '22%',
  },
  plusItemText: { fontSize: 9, fontWeight: '700', color: colors.textGray },
  icebreakerBtn: {
    marginTop: 10, backgroundColor: colors.primary,
    padding: 8, borderRadius: 8, alignItems: 'center',
  },
  icebreakerText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  errorBanner: {
    fontSize: 11, color: '#fecdd3', backgroundColor: 'rgba(127,29,29,0.8)',
    padding: 10, borderRadius: 12, marginBottom: 8,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  plusBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.chatBorder, alignItems: 'center', justifyContent: 'center',
  },
  plusBtnActive: { borderWidth: 1, borderColor: 'rgba(244,63,94,0.3)' },
  textInputWrap: { flex: 1, position: 'relative' },
  textInput: {
    height: 40, backgroundColor: colors.chatInputBg, borderRadius: 999,
    paddingLeft: 16, paddingRight: 40, color: '#e5e7eb', fontSize: 14,
    borderWidth: 1, borderColor: '#26344d',
  },
  cameraBtn: { position: 'absolute', right: 12, top: 10 },
  sendBtn: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: '#374151' },
});
