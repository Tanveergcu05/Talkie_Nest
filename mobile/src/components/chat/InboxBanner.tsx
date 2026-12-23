import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { colors, fontSizes } from '../../theme';
import { Text } from '../ui/AppText';

interface Props {
  name: string;
  preview: string;
  count: number;
  onOpen: () => void;
  onDismiss?: () => void;
}

/** A message from someone else arrived while this chat is open. */
export default function InboxBanner({ name, preview, count, onOpen, onDismiss }: Props) {
  return (
    <TouchableOpacity
      style={styles.banner}
      activeOpacity={0.9}
      onPress={onOpen}
    >
      <View style={styles.textCol}>
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <Text style={styles.preview} numberOfLines={1}>{preview}</Text>
      </View>
      <View style={styles.badge}>
        <Text style={styles.badgeText}>
          {count > 99 ? '99+' : count}
        </Text>
      </View>
      <TouchableOpacity
        onPress={(e) => {
          e.stopPropagation?.();
          onDismiss?.();
        }}
        hitSlop={10}
        style={styles.close}
      >
        <Text style={styles.closeText}>✕</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 10,
    marginBottom: 6,
    marginTop: 2,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: 'rgba(244,63,94,0.35)',
  },
  textCol: { flex: 1, minWidth: 0 },
  name: { color: '#fff', fontSize: fontSizes.sm, fontWeight: '800' },
  preview: { color: '#94a3b8', fontSize: fontSizes.xs, marginTop: 2 },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: fontSizes.xs, fontWeight: '800' },
  close: { padding: 4 },
  closeText: { color: '#94a3b8', fontSize: fontSizes.sm, fontWeight: '700' },
});
