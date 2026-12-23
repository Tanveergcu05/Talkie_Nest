import React from 'react';
import { View, TouchableOpacity, StyleSheet, Pressable } from 'react-native';
import { Text } from '../ui/AppText';
import { strings } from '../../i18n/strings';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Palette, ShieldAlert, Ban, UserCheck } from 'lucide-react-native';
import { cardShadow, themedStyles, type AppColorPalette, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

interface Props {
  visible: boolean;
  onClose: () => void;
  onTheme: () => void;
  onReport: () => void;
  onBlock: () => void;
  onUnblock?: () => void;
  /** When true, show Unblock instead of Block. */
  isBlockedByMe?: boolean;
}

export default function TopDropdownMenu({
  visible,
  onClose,
  onTheme,
  onReport,
  onBlock,
  onUnblock,
  isBlockedByMe = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const styles = createStyles(colors);
  if (!visible) return null;

  return (
    <>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={strings.a11y.closeMenu}
      />
      <View style={[
        styles.menu,
        cardShadow(isDark),
        { top: Math.max(insets.top, 8) + 44 },
      ]}>
        <TouchableOpacity
          style={styles.item}
          onPress={() => { onTheme(); onClose(); }}
          accessibilityRole="button"
        >
          <Palette size={18} color={colors.textGray} />
          <Text style={[styles.itemText, styles.blockText]}>{strings.chatTheme.title}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.item}
          onPress={() => { onReport(); onClose(); }}
        >
          <ShieldAlert size={18} color={colors.dangerText} />
          <Text style={[styles.itemText, styles.reportText]}>Report</Text>
        </TouchableOpacity>
        {isBlockedByMe ? (
          <TouchableOpacity
            style={styles.item}
            onPress={() => { onUnblock?.(); onClose(); }}
          >
            <UserCheck size={18} color={colors.emerald600} />
            <Text style={[styles.itemText, styles.unblockText]}>Unblock</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.item}
            onPress={() => { onBlock(); onClose(); }}
          >
            <Ban size={18} color={colors.textGray} />
            <Text style={[styles.itemText, styles.blockText]}>Block</Text>
          </TouchableOpacity>
        )}
      </View>
    </>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    zIndex: 90,
    backgroundColor: 'transparent',
  },
  menu: {
    position: 'absolute', right: 12, width: 208,
    borderRadius: 16,
    borderWidth: 1, padding: 8, zIndex: 100,
    backgroundColor: colors.modalBg,
    borderColor: colors.modalBorder,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, minHeight: 44, borderRadius: 12 },
  itemText: { fontSize: fontSizes.sm, fontWeight: '600' },
  reportText: { color: colors.dangerText },
  blockText: { color: colors.modalText },
  unblockText: { color: colors.emerald600 },
}));
