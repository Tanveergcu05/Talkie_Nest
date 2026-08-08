import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShieldAlert, Ban, UserCheck } from 'lucide-react-native';
import { colors, shadows } from '../../theme';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../../theme/chatThemes';

interface Props {
  visible: boolean;
  theme?: ChatTheme;
  onClose: () => void;
  onReport: () => void;
  onBlock: () => void;
  onUnblock?: () => void;
  /** When true, show Unblock instead of Block. */
  isBlockedByMe?: boolean;
}

export default function TopDropdownMenu({
  visible,
  theme = DEFAULT_CHAT_THEME,
  onClose,
  onReport,
  onBlock,
  onUnblock,
  isBlockedByMe = false,
}: Props) {
  const insets = useSafeAreaInsets();
  if (!visible) return null;

  const isDark = theme.mode === 'dark';

  return (
    <>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[
        styles.menu,
        {
          top: Math.max(insets.top, 8) + 44,
          backgroundColor: isDark ? theme.peerBubble : colors.white,
          borderColor: isDark ? theme.border : colors.rose200,
        },
      ]}>
        <TouchableOpacity
          style={styles.item}
          onPress={() => { onReport(); onClose(); }}
        >
          <ShieldAlert size={14} color="#f87171" />
          <Text style={[styles.itemText, styles.reportText]}>Report</Text>
        </TouchableOpacity>
        {isBlockedByMe ? (
          <TouchableOpacity
            style={styles.item}
            onPress={() => { onUnblock?.(); onClose(); }}
          >
            <UserCheck size={14} color={colors.emerald400} />
            <Text style={[styles.itemText, styles.unblockText]}>Unblock</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.item}
            onPress={() => { onBlock(); onClose(); }}
          >
            <Ban size={14} color={isDark ? theme.mutedText : '#9ca3af'} />
            <Text style={[styles.itemText, { color: theme.titleText }]}>Block</Text>
          </TouchableOpacity>
        )}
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
    position: 'absolute', right: 12, width: 180,
    borderRadius: 16,
    borderWidth: 1, padding: 8, zIndex: 100,
    ...shadows.card,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12 },
  itemText: { fontSize: 12, fontWeight: '600' },
  reportText: { color: colors.red400 },
  unblockText: { color: colors.emerald400 },
});
