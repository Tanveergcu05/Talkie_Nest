import React from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { Text, TextInput } from '../ui/AppText';
import { strings } from '../../i18n/strings';
import { Plus, Camera, Send, Sparkles, Gift, Gamepad2, Reply, X } from 'lucide-react-native';
import { themedStyles, type AppColorPalette, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { ChatMessage } from '../../types';
import { ChatTheme } from '../../theme/chatThemes';
import { TRUTH_DARES } from '../../utils/chatConstants';
import AppNotice from '../ui/AppNotice';

interface Props {
  theme: ChatTheme;
  inputText: string;
  errorMessage: string;
  showPlusMenu: boolean;
  coinBalance: number;
  canSend: boolean;
  replyTo?: ChatMessage | null;
  onCancelReply?: () => void;
  onChangeText: (text: string) => void;
  onTogglePlusMenu: () => void;
  onSend: () => void;
  onOpenCamera: () => void;
  onOpenGift: () => void;
  onSendSpecial: (prefix: string, payload: string) => void;
}

export default function ChatInputBar({
  theme,
  inputText,
  errorMessage,
  showPlusMenu,
  coinBalance,
  canSend,
  replyTo,
  onCancelReply,
  onChangeText,
  onTogglePlusMenu,
  onSend,
  onOpenCamera,
  onOpenGift,
  onSendSpecial,
}: Props) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={[styles.bar, { backgroundColor: theme.header, borderTopColor: theme.border }]}>
      {showPlusMenu && (
        <View style={[styles.plusMenu, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
          <View style={styles.plusHeader}>
            <Sparkles size={14} color={colors.primary} />
            <Text style={[styles.plusTitle, { color: theme.titleText }]}>Premium Tools</Text>
            <Text style={[styles.plusCoins, { color: theme.mutedText }]}>{coinBalance} Coins</Text>
          </View>
          <View style={styles.plusRow}>
            <TouchableOpacity
              style={[styles.plusItem, { backgroundColor: theme.bg, borderColor: theme.border }]}
              onPress={onOpenGift}
            >
              <Gift size={20} color={colors.yellow400} />
              <Text style={[styles.plusItemText, { color: theme.mutedText }]}>Gift</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.plusItem, { backgroundColor: theme.bg, borderColor: theme.border }]}
              onPress={() => onSendSpecial('[GAME]', TRUTH_DARES[Math.floor(Math.random() * TRUTH_DARES.length)])}
            >
              <Gamepad2 size={20} color={colors.violet600} />
              <Text style={[styles.plusItemText, { color: theme.mutedText }]}>Game</Text>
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

      {replyTo && (
        <View style={[styles.replyBar, { backgroundColor: theme.bg, borderLeftColor: colors.primary }]}>
          <Reply size={14} color={colors.primary} />
          <View style={styles.replyBody}>
            <Text style={styles.replyName}>
              {replyTo.sender === 'user' ? 'You' : 'Them'}
            </Text>
            <Text style={[styles.replyText, { color: theme.mutedText }]} numberOfLines={1}>
              {replyTo.type === 'image' || replyTo.type === 'video' || replyTo.type === 'audio' || replyTo.type === 'view-once'
                ? (replyTo.type === 'audio' ? 'Audio' : replyTo.type === 'video' ? 'Video' : 'Photo')
                : replyTo.text}
            </Text>
          </View>
          <TouchableOpacity
            onPress={onCancelReply}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel={strings.a11y.cancelReply}
          >
            <X size={16} color={colors.textGray} />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.inputRow}>
        <TouchableOpacity
          style={[styles.plusBtn, { backgroundColor: theme.bg, borderColor: theme.border }, showPlusMenu && styles.plusBtnActive]}
          onPress={onTogglePlusMenu}
          hitSlop={2}
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.attachMenu}
          accessibilityState={{ expanded: showPlusMenu }}
        >
          <Plus size={20} color={showPlusMenu ? colors.primary : colors.textGray} />
        </TouchableOpacity>
        <View style={styles.textInputWrap}>
          <TextInput
            value={inputText}
            onChangeText={onChangeText}
            placeholder={strings.chat.typeMessage}
            placeholderTextColor={theme.mutedText}
            style={[styles.textInput, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder, color: theme.titleText }]}
            multiline
            blurOnSubmit={false}
            returnKeyType="default"
            underlineColorAndroid="transparent"
            {...(Platform.OS === 'android' ? { includeFontPadding: false } : {})}
          />
          <TouchableOpacity
            style={styles.cameraBtn}
            onPress={onOpenCamera}
            hitSlop={13}
            accessibilityRole="button"
            accessibilityLabel={strings.a11y.openCamera}
          >
            <Camera size={18} color={colors.primary} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={[styles.sendBtn, !canSend && styles.sendBtnDisabled]}
          onPress={onSend}
          disabled={!canSend}
          hitSlop={2}
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.sendMessage}
          accessibilityState={{ disabled: !canSend }}
        >
          <Send size={18} color={colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    padding: 12,
  },
  plusMenu: {
    borderRadius: 16, padding: 14,
    marginBottom: 8, borderWidth: 1,
  },
  plusHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  plusTitle: { fontSize: fontSizes.xs, fontWeight: '700', flex: 1 },
  plusCoins: { fontSize: fontSizes.xs },
  plusRow: { flexDirection: 'row', gap: 12, justifyContent: 'center' },
  plusItem: {
    alignItems: 'center', gap: 6, padding: 14,
    borderRadius: 16, minWidth: 84, borderWidth: 1,
  },
  plusItemText: { fontSize: fontSizes.xs, fontWeight: '700' },
  errorNotice: { marginBottom: 8 },
  replyBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 12, padding: 10, marginBottom: 8,
    borderLeftWidth: 3,
  },
  replyBody: { flex: 1 },
  replyName: { fontSize: fontSizes.xs, fontWeight: '800', color: colors.primary },
  replyText: { fontSize: fontSizes.xs, marginTop: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  plusBtn: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1,
  },
  plusBtnActive: { borderColor: colors.rose200 },
  textInputWrap: { flex: 1, position: 'relative' },
  textInput: {
    minHeight: 40, maxHeight: 100,
    borderRadius: 999,
    paddingLeft: 16, paddingRight: 40, paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: fontSizes.sm,
    borderWidth: 1,
  },
  cameraBtn: { position: 'absolute', right: 12, top: 10 },
  sendBtn: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },
}));
