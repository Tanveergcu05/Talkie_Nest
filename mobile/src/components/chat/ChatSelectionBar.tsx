import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Trash2, Info, Reply } from 'lucide-react-native';
import { colors } from '../../theme';
import { ChatTheme } from '../../theme/chatThemes';
import { a11yIconButton } from '../../utils/a11y';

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
  const iconColor = theme.titleText;
  const mutedIcon = theme.mutedText;

  return (
    <View style={[styles.header, { backgroundColor: theme.header, borderBottomColor: theme.border, paddingTop: insets.top }]}>
      <TouchableOpacity onPress={onCancel} style={styles.iconBtn} {...a11yIconButton('Cancel selection')}>
        <ArrowLeft size={20} color={iconColor} />
      </TouchableOpacity>
      <Text style={[styles.count, { color: theme.titleText }]}>{count}</Text>
      <View style={styles.actions}>
        {onReply && (
          <TouchableOpacity
            onPress={onReply}
            style={styles.iconBtn}
            disabled={count !== 1}
            {...a11yIconButton('Reply', { disabled: count !== 1 })}
          >
            <Reply size={20} color={count === 1 ? iconColor : mutedIcon} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={onInfo}
          style={styles.iconBtn}
          disabled={count !== 1}
          {...a11yIconButton('Message info', { disabled: count !== 1 })}
        >
          <Info size={20} color={count === 1 ? iconColor : mutedIcon} />
        </TouchableOpacity>
        <TouchableOpacity onPress={onDelete} style={styles.iconBtn} {...a11yIconButton('Delete messages')}>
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
  iconBtn: { padding: 4, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  count: { flex: 1, fontSize: 18, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 4 },
});
