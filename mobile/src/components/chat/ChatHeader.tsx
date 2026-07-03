import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ArrowLeft, MoreVertical, Shield } from 'lucide-react-native';
import { colors } from '../../theme';
import { formatTimer } from '../../utils/matchUtils';

interface Props {
  friendDisplayId: string;
  interests: string[];
  secondsLeft: number;
  isSafeZone: boolean;
  showMenu: boolean;
  onExit: () => void;
  onToggleMenu: () => void;
}

export default function ChatHeader({
  friendDisplayId,
  interests,
  secondsLeft,
  isSafeZone,
  showMenu,
  onExit,
  onToggleMenu,
}: Props) {
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={onExit} style={styles.iconBtn} hitSlop={8}>
        <ArrowLeft size={20} color={colors.textGray} />
      </TouchableOpacity>
      <View style={styles.center}>
        <View style={styles.idRow}>
          <View style={styles.liveDot} />
          <Text style={styles.friendId} numberOfLines={1}>{friendDisplayId}</Text>
        </View>
        <View style={styles.tagRow}>
          {interests.slice(0, 2).map((t) => (
            <Text key={t} style={styles.tag}>{t}</Text>
          ))}
        </View>
      </View>
      <View style={[styles.timerBadge, isSafeZone && styles.timerSafe]}>
        {isSafeZone ? (
          <Shield size={12} color={colors.emerald400} />
        ) : (
          <View style={styles.timerDot} />
        )}
        <Text style={[styles.timerText, isSafeZone && styles.timerTextSafe]}>
          {isSafeZone ? 'SECURE' : formatTimer(secondsLeft)}
        </Text>
      </View>
      <TouchableOpacity onPress={onToggleMenu} style={styles.iconBtn} hitSlop={8}>
        <MoreVertical size={20} color={colors.textGray} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56, backgroundColor: colors.chatHeader,
    borderBottomWidth: 1, borderBottomColor: colors.chatBorder,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8,
  },
  iconBtn: { padding: 4 },
  center: { flex: 1 },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  friendId: { fontSize: 12, fontWeight: '700', color: '#e5e7eb', letterSpacing: 0.5, flex: 1 },
  tagRow: { flexDirection: 'row', gap: 4, marginTop: 2 },
  tag: {
    fontSize: 9, backgroundColor: '#1a2333', color: colors.textGray,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
  },
  timerBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 4,
    backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 999,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.4)',
  },
  timerSafe: { borderColor: 'rgba(52,211,153,0.4)' },
  timerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  timerText: { fontSize: 11, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  timerTextSafe: { color: colors.emerald400 },
});
