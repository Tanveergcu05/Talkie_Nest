import React from 'react';
import {
  View, Text, TouchableOpacity, TextInput, StyleSheet, Platform,
} from 'react-native';
import { Plus, Camera, Send, Sparkles, Gift, Gamepad2 } from 'lucide-react-native';
import { colors } from '../../theme';
import { TRUTH_DARES } from '../../utils/chatConstants';
import AppNotice from '../ui/AppNotice';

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
  onOpenGift: () => void;
  onSendSpecial: (prefix: string, payload: string) => void;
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
  onOpenGift,
  onSendSpecial,
}: Props) {
  return (
    <View style={styles.bar}>
      {showPlusMenu && (
        <View style={styles.plusMenu}>
          <View style={styles.plusHeader}>
            <Sparkles size={14} color={colors.primary} />
            <Text style={styles.plusTitle}>Premium Tools</Text>
            <Text style={styles.plusCoins}>{coinBalance} Coins</Text>
          </View>
          <View style={styles.plusRow}>
            <TouchableOpacity
              style={styles.plusItem}
              onPress={onOpenGift}
            >
              <Gift size={20} color={colors.yellow400} />
              <Text style={styles.plusItemText}>Gift</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.plusItem}
              onPress={() => onSendSpecial('[GAME]', TRUTH_DARES[Math.floor(Math.random() * TRUTH_DARES.length)])}
            >
              <Gamepad2 size={20} color="#a78bfa" />
              <Text style={styles.plusItemText}>Game</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <AppNotice
        message={errorMessage}
        variant="error"
        visible={!!errorMessage}
        style={styles.errorNotice}
      />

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
            placeholder="Type a message..."
            placeholderTextColor="#6b7280"
            style={styles.textInput}
            multiline
            blurOnSubmit={false}
            returnKeyType="default"
            underlineColorAndroid="transparent"
            {...(Platform.OS === 'android' ? { includeFontPadding: false } : {})}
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
  plusHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  plusTitle: { fontSize: 11, fontWeight: '700', color: '#e5e7eb', flex: 1 },
  plusCoins: { fontSize: 10, color: colors.textGray },
  plusRow: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
  plusItem: {
    alignItems: 'center', gap: 6, padding: 14,
    backgroundColor: '#1b2539', borderRadius: 16, minWidth: 100,
  },
  plusItemText: { fontSize: 11, fontWeight: '700', color: colors.textGray },
  errorNotice: { marginBottom: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  plusBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.chatBorder, alignItems: 'center', justifyContent: 'center',
  },
  plusBtnActive: { borderWidth: 1, borderColor: 'rgba(244,63,94,0.3)' },
  textInputWrap: { flex: 1, position: 'relative' },
  textInput: {
    minHeight: 40, maxHeight: 100,
    backgroundColor: colors.chatInputBg, borderRadius: 999,
    paddingLeft: 16, paddingRight: 40, paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    color: '#e5e7eb', fontSize: 14,
    borderWidth: 1, borderColor: '#26344d',
  },
  cameraBtn: { position: 'absolute', right: 12, top: 10 },
  sendBtn: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: '#374151' },
});
