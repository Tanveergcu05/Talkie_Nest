import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, MoreVertical, ShieldCheck } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../theme';
import { ChatTheme, isLightChatTheme } from '../../theme/chatThemes';
import { formatTimer } from '../../utils/matchUtils';

interface Props {
  friendName: string;
  /** Talkie ID shown under the display name */
  talkieId?: string;
  avatarUri?: string;
  secondsLeft: number;
  isSafeZone: boolean;
  showMenu: boolean;
  theme: ChatTheme;
  isVerified?: boolean;
  peerOnline?: boolean;
  /** Chat partner is the AI fallback, not a real person. Always disclosed. */
  isAi?: boolean;
  /** Unread messages from other chats (WhatsApp / Telegram style). */
  otherUnreadCount?: number;
  onExit: () => void;
  onToggleMenu: () => void;
  onPressName?: () => void;
  onPressUnread?: () => void;
}

export default function ChatHeader({
  friendName,
  talkieId,
  avatarUri,
  secondsLeft,
  isSafeZone,
  theme,
  isVerified,
  peerOnline,
  isAi = false,
  otherUnreadCount = 0,
  onExit,
  onToggleMenu,
  onPressName,
  onPressUnread,
}: Props) {
  const insets = useSafeAreaInsets();
  const urgent = !isSafeZone && secondsLeft <= 15;
  const initial = friendName.trim().charAt(0).toUpperCase() || '?';
  const unreadLabel = otherUnreadCount > 99 ? '99+' : String(otherUnreadCount);
  const showTalkieId = !!talkieId && talkieId !== friendName;

  return (
    <View style={[
      styles.header,
      { backgroundColor: theme.header, borderBottomColor: theme.border, paddingTop: insets.top },
    ]}>
      <TouchableOpacity
        onPress={otherUnreadCount > 0 && onPressUnread ? onPressUnread : onExit}
        style={styles.backWrap}
        hitSlop={8}
        accessibilityLabel={otherUnreadCount > 0 ? `${otherUnreadCount} unread chats` : 'Back'}
      >
        <ArrowLeft size={22} color={colors.textGray} />
        {otherUnreadCount > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>{unreadLabel}</Text>
          </View>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.profileTap}
        onPress={onPressName}
        disabled={!onPressName}
        activeOpacity={0.75}
      >
        <View style={styles.avatarWrap}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatar} />
          ) : (
            <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </LinearGradient>
          )}
          {peerOnline === true && <View style={styles.onlineBadge} />}
        </View>

        <View style={styles.nameCol}>
          <View style={styles.nameRow}>
            <Text style={[styles.friendName, { color: theme.titleText }]} numberOfLines={1}>{friendName}</Text>
            {isAi && (
              <View style={styles.aiBadge} accessibilityLabel="AI chat partner">
                <Text style={styles.verifiedBadgeText}>AI</Text>
              </View>
            )}
            {isVerified && !isAi && (
              <View style={styles.verifiedBadge}>
                <ShieldCheck size={12} color="#fff" />
                <Text style={styles.verifiedBadgeText}>Verified</Text>
              </View>
            )}
          </View>
          {showTalkieId ? (
            <Text style={styles.talkieId} numberOfLines={1}>{talkieId}</Text>
          ) : null}
          {isAi ? (
            <Text style={[styles.statusText, styles.onlineText]}>AI chat partner · not a real person</Text>
          ) : peerOnline !== undefined && (
            <Text style={[styles.statusText, peerOnline ? styles.onlineText : styles.offlineText]}>
              {peerOnline ? 'Online' : 'Offline'}
            </Text>
          )}
        </View>
      </TouchableOpacity>

      {!isSafeZone && (
        <View style={[styles.timerBadge, urgent && styles.timerUrgent, isLightChatTheme(theme) && styles.timerBadgeLight]}>
          <View style={[styles.timerDot, urgent && styles.timerDotUrgent]} />
          <Text style={[styles.timerText, urgent && styles.timerTextUrgent]}>
            {formatTimer(secondsLeft)}
          </Text>
        </View>
      )}

      <TouchableOpacity onPress={onToggleMenu} style={styles.iconBtn} hitSlop={8}>
        <MoreVertical size={22} color={colors.textGray} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 56,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
    gap: 4,
  },
  iconBtn: { padding: 6 },
  backWrap: {
    padding: 6,
    position: 'relative',
    marginRight: 2,
  },
  unreadBadge: {
    position: 'absolute',
    top: 0,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  unreadBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
  },
  profileTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  avatarWrap: {
    position: 'relative',
    width: 40,
    height: 40,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  onlineBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.emerald400,
    borderWidth: 2,
    borderColor: '#fff',
  },
  nameCol: { flex: 1, minWidth: 0, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  friendName: {
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
  },
  talkieId: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textLight,
    marginTop: 1,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.emerald400,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    flexShrink: 0,
  },
  verifiedBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
  aiBadge: {
    backgroundColor: '#7c3aed',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    flexShrink: 0,
  },
  statusText: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  onlineText: { color: colors.emerald400 },
  offlineText: { color: '#9ca3af' },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(244,63,94,0.35)',
  },
  timerBadgeLight: {
    backgroundColor: colors.rose50,
    borderColor: colors.rose200,
  },
  timerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  timerUrgent: { borderColor: 'rgba(239,68,68,0.7)' },
  timerDotUrgent: { backgroundColor: '#ef4444' },
  timerText: { fontSize: 11, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  timerTextUrgent: { color: '#ef4444' },
});
