import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui/AppText';
import { strings } from '../../i18n/strings';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Trash2, Info, Reply } from 'lucide-react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { ChatTheme } from '../../theme/chatThemes';
import { fontSizes } from '../../theme';

interface Props {
  count: number;
  theme: ChatTheme;
  onCancel: () => void;
  onInfo: () => void;
  onReply?: () => void;
  onDelete: () => void;
}

export default function ChatSelectionBar({ count, theme, onCancel, onInfo, onReply, onDelete }: Props) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const iconColor = theme.titleText;
  const mutedIcon = theme.mutedText;

  return (
    <View style={[styles.header, { backgroundColor: theme.header, borderBottomColor: theme.border, paddingTop: insets.top }]}>
      <TouchableOpacity
        onPress={onCancel}
        style={styles.iconBtn}
        accessibilityRole="button"
        accessibilityLabel={strings.a11y.cancelSelection}
      >
        <ArrowLeft size={20} color={iconColor} />
      </TouchableOpacity>
      <Text
        style={[styles.count, { color: theme.titleText }]}
        accessibilityLabel={strings.a11y.selectedCount(count)}
      >
        {count}
      </Text>
      <View style={styles.actions}>
        {onReply && (
          <TouchableOpacity
            onPress={onReply}
            style={styles.iconBtn}
            disabled={count !== 1}
            accessibilityRole="button"
            accessibilityLabel={strings.a11y.replyToMessage}
            accessibilityState={{ disabled: count !== 1 }}
          >
            <Reply size={20} color={count === 1 ? iconColor : mutedIcon} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={onInfo}
          style={styles.iconBtn}
          disabled={count !== 1}
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.messageInfo}
          accessibilityState={{ disabled: count !== 1 }}
        >
          <Info size={20} color={count === 1 ? iconColor : mutedIcon} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onDelete}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.deleteMessages(count)}
        >
          <Trash2 size={20} color={colors.red400} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 56, borderBottomWidth: 1,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 8, gap: 8,
  },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: { flex: 1, fontSize: fontSizes.lg, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 0 },
});
