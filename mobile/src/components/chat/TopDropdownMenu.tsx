import React from 'react';
import { View, TouchableOpacity, StyleSheet, Pressable } from 'react-native';
import { Text } from '../ui/AppText';
import { strings } from '../../i18n/strings';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShieldAlert, Ban, UserCheck } from 'lucide-react-native';
import { cardShadow, themedStyles, type AppColorPalette, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

interface Props {
  visible: boolean;
  onClose: () => void;
  onReport: () => void;
  onBlock: () => void;
  onUnblock?: () => void;
  /** When true, show Unblock instead of Block. */
  isBlockedByMe?: boolean;
}

export default function TopDropdownMenu({
  visible,
  onClose,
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
          onPress={() => { onReport(); onClose(); }}
        >
          <ShieldAlert size={14} color={colors.red400} />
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
            <Ban size={14} color={colors.textLight} />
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
    position: 'absolute', right: 12, width: 180,
    borderRadius: 16,
    borderWidth: 1, padding: 8, zIndex: 100,
    backgroundColor: colors.modalBg,
    borderColor: colors.modalBorder,
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 12 },
  itemText: { fontSize: fontSizes.xs, fontWeight: '600' },
  reportText: { color: colors.red400 },
  blockText: { color: colors.modalText },
  unblockText: { color: colors.emerald400 },
}));
