import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { ChevronRight, UserCheck } from 'lucide-react-native';
import { Text } from '../ui/AppText';
import { GradientAvatar } from '../ui/GradientAvatar';
import SwipeToDeleteRow from '../ui/SwipeToDeleteRow';
import { useAppTheme } from '../../context/ThemeContext';
import { formatChatListDate, lastMessageAtFromMessages } from '../../services/chatHistoryService';
import { cardShadow, MAX_FONT_SCALE_TIGHT, radius } from '../../theme';
import type { SavedChatSession } from '../../types';
import { createStyles } from './styles';

interface Props {
  session: SavedChatSession;
  unread: number;
  isBlocked: boolean;
  isOnline: boolean;
  /** Swiped open, with the delete button showing */
  rowOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenChat: (session: SavedChatSession) => void;
  onDelete: (session: SavedChatSession) => void;
  onUnblock: (friendId: string, friendName: string) => Promise<void>;
}

function chatLastPreview(lastMsg?: { text?: string; type?: string; mediaType?: string }): string {
  if (!lastMsg) return 'Chat saved. Tap to open.';
  const kind = lastMsg.type === 'view-once'
    ? lastMsg.mediaType
    : (lastMsg.type && lastMsg.type !== 'text' ? lastMsg.type : lastMsg.mediaType);
  if (kind === 'image') return 'Photo';
  if (kind === 'video') return 'Video';
  if (kind === 'audio') return 'Audio';
  const text = lastMsg.text?.trim();
  return text ? text.slice(0, 60) : 'No messages';
}

export default function ChatRow({
  session, unread, isBlocked, isOnline, rowOpen, onOpenChange, onOpenChat, onDelete, onUnblock,
}: Props) {
  const { colors, isDark } = useAppTheme();
  const cardShadowStyle = cardShadow(isDark);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const lastMsg = session.messages.filter((m) => m.sender !== 'system').at(-1);
  const preview = chatLastPreview(lastMsg);
  const dateLabel = formatChatListDate(
    lastMsg?.createdAt,
    session.lastMessageAt,
    lastMessageAtFromMessages(session.messages),
  );
  const deleteLabel = `Delete chat with ${session.friendName}`;

  return (
    <SwipeToDeleteRow
      isOpen={rowOpen}
      onOpenChange={onOpenChange}
      onDelete={() => onDelete(session)}
      deleteLabel={deleteLabel}
      actionColor={colors.red500}
      borderRadius={radius.lg}
      containerStyle={[styles.chatRowWrap, cardShadowStyle]}
      style={styles.chatRow}
    >
      <TouchableOpacity
        style={styles.chatRowMain}
        onPress={() => {
          if (rowOpen) {
            onOpenChange(false);
            return;
          }
          onOpenChange(false);
          onOpenChat(session);
        }}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${session.friendName}${unread > 0 ? `, ${unread} unread` : ''}`}
        accessibilityHint="Swipe left to delete"
        accessibilityActions={[{ name: 'delete', label: deleteLabel }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'delete') onDelete(session);
        }}
      >
        <View style={styles.chatAvatarWrap}>
          <GradientAvatar id={session.friendId} name={session.friendName} size={44} />
          {isOnline ? <View style={styles.chatPresenceDot} /> : null}
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.chatRowTop}>
            <Text style={[styles.chatName, unread > 0 && styles.chatNameUnread]} numberOfLines={1}>
              {session.friendName}
            </Text>
            {isBlocked ? (
              <Text style={styles.chatBlockedBadge}>Blocked</Text>
            ) : null}
          </View>
          <Text style={[styles.chatPreview, unread > 0 && styles.chatPreviewUnread]} numberOfLines={1}>
            {isBlocked ? 'You blocked this user' : (
              <>
                {lastMsg?.status === 'pending' ? <Text style={styles.chatPreviewWaiting}>Waiting to send: </Text> : null}
                {lastMsg?.status === 'failed' ? <Text style={styles.chatPreviewFailed}>Not sent: </Text> : null}
                {preview}
              </>
            )}
          </Text>
          {!!dateLabel && (
            <Text style={styles.chatDate}>{dateLabel}</Text>
          )}
        </View>
        {unread > 0 && !isBlocked ? (
          <View style={styles.chatRowUnreadBadge}>
            <Text style={styles.chatRowUnreadText} maxFontSizeMultiplier={MAX_FONT_SCALE_TIGHT}>{unread > 99 ? '99+' : unread}</Text>
          </View>
        ) : !isBlocked ? (
          <ChevronRight size={16} color={colors.textLight} />
        ) : null}
      </TouchableOpacity>
      {isBlocked ? (
        <TouchableOpacity
          style={styles.chatUnblockBtn}
          onPress={() => {
            void onUnblock(session.friendId, session.friendName);
          }}
          hitSlop={8}
        >
          <UserCheck size={14} color={colors.emerald400} />
          <Text style={styles.chatUnblockText}>Unblock</Text>
        </TouchableOpacity>
      ) : null}
    </SwipeToDeleteRow>
  );
}
