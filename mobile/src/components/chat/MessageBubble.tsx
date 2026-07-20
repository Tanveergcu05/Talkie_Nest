import React from 'react';
import { View, Text, TouchableOpacity, Pressable, StyleSheet, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Heart, Volume2, MapPin, Gift, Eye, Play, Check, CheckCheck } from 'lucide-react-native';
import { ChatMessage } from '../../types';
import { colors } from '../../theme';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../../theme/chatThemes';
import AvVideo from './AvVideo';

interface Props {
  message: ChatMessage;
  theme?: ChatTheme;
  isSelected?: boolean;
  selectionMode?: boolean;
  onOpenViewOnce: (message: ChatMessage) => void;
  onOpenMedia?: (message: ChatMessage) => void;
  onLongPress?: () => void;
  onPress?: () => void;
}

function isViewOnceOpened(message: ChatMessage): boolean {
  return message.viewOnceState === 'viewed' || !!message.readAt || message.text === 'VIEW ONCE';
}

function MessageMeta({ message, theme }: { message: ChatMessage; theme: ChatTheme }) {
  const isUser = message.sender === 'user';
  return (
    <View style={styles.metaRow}>
      <Text style={[styles.timestamp, { color: theme.mutedText }]}>{message.timestamp}</Text>
      {isUser && (
        message.status === 'seen'
          ? <CheckCheck size={13} color={colors.primary} />
          : <Check size={13} color={theme.mutedText} />
      )}
    </View>
  );
}

function ReplyQuote({ replyTo, isUser }: { replyTo: NonNullable<ChatMessage['replyTo']>; isUser: boolean }) {
  return (
    <View style={[styles.replyQuote, isUser ? styles.replyQuoteUser : styles.replyQuotePeer]}>
      <Text style={[styles.replyQuoteName, isUser ? styles.replyQuoteNameUser : styles.replyQuoteNamePeer]}>
        {replyTo.sender === 'user' ? 'You' : 'Them'}
      </Text>
      <Text style={[styles.replyQuoteText, isUser ? styles.replyQuoteTextUser : styles.replyQuoteTextPeer]} numberOfLines={2}>{replyTo.text}</Text>
    </View>
  );
}

function ChatMedia({ uri, isVideo, onOpen }: { uri: string; isVideo: boolean; onOpen?: () => void }) {
  if (isVideo) {
    return (
      <Pressable onPress={onOpen} disabled={!onOpen} style={styles.mediaTap}>
        <AvVideo
          uri={uri}
          style={styles.chatImage}
          resizeMode="cover"
          useNativeControls={false}
        />
        <View style={styles.playOverlay} pointerEvents="none">
          <View style={styles.playCircle}>
            <Play size={28} color="#fff" fill="#fff" />
          </View>
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={onOpen} disabled={!onOpen}>
      <Image source={{ uri }} style={styles.chatImage} resizeMode="cover" />
    </Pressable>
  );
}

export default function MessageBubble({
  message, theme = DEFAULT_CHAT_THEME, isSelected,
  selectionMode, onOpenViewOnce, onOpenMedia, onLongPress, onPress,
}: Props) {
  if (message.sender === 'system') {
    return (
      <View style={styles.systemWrap}>
        <Text style={styles.systemText}>{message.text}</Text>
      </View>
    );
  }

  const isUser = message.sender === 'user';
  const opened = isViewOnceOpened(message);

  if (message.type === 'image' || message.type === 'video' || message.type === 'audio') {
    const isVideo = message.type === 'video' || message.mediaType === 'video';
    const isAudio = message.type === 'audio' || message.mediaType === 'audio';
    const openMedia = !selectionMode && !isAudio
      ? () => onOpenMedia?.(message)
      : undefined;
    return (
      <Pressable
        onPress={selectionMode ? onPress : (isAudio ? onPress : openMedia)}
        onLongPress={onLongPress}
      >
        <View style={[styles.col, isUser ? styles.right : styles.left, isSelected && styles.selected]}>
          {isAudio ? (
            isUser ? (
              <LinearGradient colors={theme.userBubble} style={styles.audioBubble}>
                <View style={styles.audioFallback}>
                  <Volume2 size={16} color="#fff" />
                  <Text style={styles.audioFallbackTextUser}>Audio message</Text>
                </View>
              </LinearGradient>
            ) : (
              <View style={[styles.audioBubble, styles.peerAudioBubble, { backgroundColor: theme.peerBubble, borderColor: theme.border }]}>
                <View style={styles.audioFallback}>
                  <Volume2 size={16} color={colors.primary} />
                  <Text style={styles.audioFallbackTextPeer}>Audio message</Text>
                </View>
              </View>
            )
          ) : (
            <ChatMedia uri={message.text} isVideo={isVideo} onOpen={openMedia} />
          )}
          {!selectionMode && <MessageMeta message={message} theme={theme} />}
        </View>
      </Pressable>
    );
  }

  if (message.type === 'view-once') {
    const showPreview = isUser && !opened;
    const isVideo = message.mediaType === 'video';
    if (showPreview) {
      const openMedia = !selectionMode ? () => onOpenMedia?.(message) : undefined;
      return (
        <Pressable onPress={selectionMode ? onPress : openMedia} onLongPress={onLongPress}>
          <View style={[styles.col, styles.right, isSelected && styles.selected]}>
            <View style={styles.viewOncePreviewWrap}>
              <ChatMedia uri={message.text} isVideo={isVideo} onOpen={openMedia} />
              <View style={styles.viewOnceBadge} pointerEvents="none">
                <Eye size={14} color="#fff" />
                <Text style={styles.viewOnceBadgeText}>1</Text>
              </View>
            </View>
            {!selectionMode && <Text style={[styles.timestamp, { color: theme.mutedText }]}>{message.timestamp}</Text>}
          </View>
        </Pressable>
      );
    }

    return (
      <TouchableOpacity
        onPress={selectionMode ? onPress : () => onOpenViewOnce(message)}
        onLongPress={onLongPress}
        style={[styles.col, isUser ? styles.right : styles.left, isSelected && styles.selected]}
        disabled={!selectionMode && opened}
      >
        <View style={[styles.viewOnceCard, { backgroundColor: theme.peerBubble, borderColor: theme.border }, opened && styles.viewOnceOpened]}>
          {isVideo ? (
            <Play size={40} color={colors.primary} fill={!opened ? colors.primary : 'transparent'} />
          ) : (
            <Heart size={48} color={colors.primary} fill={!opened ? colors.primary : 'transparent'} />
          )}
          <Text style={styles.viewOnceLabel}>
            {opened ? 'OPENED ✓' : isVideo ? 'VIEW ONCE VIDEO' : 'VIEW ONCE'}
          </Text>
        </View>
        {!selectionMode && <Text style={[styles.timestamp, { color: theme.mutedText }]}>{message.timestamp}</Text>}
      </TouchableOpacity>
    );
  }

  const text = message.text;
  let content: React.ReactNode = (
    <Text style={isUser ? styles.userText : [styles.peerText, { color: theme.peerText }]}>{text}</Text>
  );

  if (text.startsWith('[AUDIO]')) {
    content = (
      <View style={styles.specialRow}>
        <Volume2 size={16} color="#fde68a" />
        <View>
          <Text style={styles.specialLabel}>AUDIO</Text>
          <Text style={styles.specialBody}>{text.replace('[AUDIO]', '').trim()}</Text>
        </View>
      </View>
    );
  } else if (text.startsWith('[LOCATION]')) {
    content = (
      <View style={styles.specialRow}>
        <MapPin size={16} color={colors.cyan300} />
        <View>
          <Text style={[styles.specialLabel, { color: colors.cyan300 }]}>ENCRYPTED NODE MAP</Text>
          <Text style={styles.specialBody}>{text.replace('[LOCATION]', '').trim()}</Text>
        </View>
      </View>
    );
  } else if (text.startsWith('[GIFT]')) {
    content = (
      <View style={styles.specialRow}>
        <Gift size={24} color="#fef08a" />
        <View>
          <Text style={styles.giftLabel}>COIN TRANSFER</Text>
          <Text style={styles.giftBody}>{text.replace('[GIFT]', '').trim()}</Text>
        </View>
      </View>
    );
  } else if (text.startsWith('[GAME]')) {
    content = (
      <View>
        <Text style={styles.gameLabel}>TRUTH OR DARE</Text>
        <Text style={styles.gameBody}>"{text.replace('[GAME]', '').trim()}"</Text>
      </View>
    );
  }

  return (
    <Pressable onPress={onPress} onLongPress={onLongPress}>
      <View style={[styles.col, isUser ? styles.right : styles.left, isSelected && styles.selected]}>
        {isUser ? (
          <LinearGradient colors={theme.userBubble} style={styles.userBubble}>
            {message.replyTo && <ReplyQuote replyTo={message.replyTo} isUser />}
            {content}
          </LinearGradient>
        ) : (
          <View style={[styles.peerBubble, { backgroundColor: theme.peerBubble, borderColor: theme.border }]}>
            {message.replyTo && <ReplyQuote replyTo={message.replyTo} isUser={false} />}
            {content}
          </View>
        )}
        {!selectionMode && <MessageMeta message={message} theme={theme} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  col: { maxWidth: '80%', marginBottom: 12 },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  selected: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  systemWrap: { alignItems: 'center', marginVertical: 8 },
  systemText: {
    fontSize: 10, color: colors.emerald600, backgroundColor: '#f0fdf4',
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999,
    borderWidth: 1, borderColor: '#bbf7d0', fontWeight: '700',
  },
  userBubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderTopRightRadius: 4 },
  peerBubble: {
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderTopLeftRadius: 4,
    borderWidth: 1,
  },
  userText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  peerText: { fontSize: 14, lineHeight: 20 },
  timestamp: { fontSize: 9, marginTop: 4, paddingHorizontal: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  replyQuote: {
    borderLeftWidth: 3, borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 6, marginBottom: 6,
  },
  replyQuoteUser: {
    borderLeftColor: 'rgba(255,255,255,0.5)',
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  replyQuotePeer: {
    borderLeftColor: colors.primary,
    backgroundColor: colors.rose50,
  },
  replyQuoteName: { fontSize: 10, fontWeight: '800' },
  replyQuoteNameUser: { color: '#fde68a' },
  replyQuoteNamePeer: { color: colors.primary },
  replyQuoteText: { fontSize: 12, marginTop: 1 },
  replyQuoteTextUser: { color: 'rgba(255,255,255,0.9)' },
  replyQuoteTextPeer: { color: colors.textGray },
  chatImage: {
    width: 200, height: 200, borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
  },
  mediaTap: { position: 'relative' },
  playOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderRadius: 16,
  },
  playCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
  audioBubble: {
    paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderTopRightRadius: 4,
    minWidth: 140,
  },
  peerAudioBubble: {
    borderTopRightRadius: 16, borderTopLeftRadius: 4, borderWidth: 1,
  },
  audioFallback: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  audioFallbackTextUser: { color: '#fff', fontSize: 13, fontWeight: '700' },
  audioFallbackTextPeer: { color: colors.textDark, fontSize: 13, fontWeight: '700' },
  viewOncePreviewWrap: { position: 'relative' },
  viewOnceBadge: {
    position: 'absolute', bottom: 8, left: 8,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12,
  },
  viewOnceBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  viewOnceCard: {
    width: 160, height: 160, borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  viewOnceOpened: { opacity: 0.55 },
  viewOnceLabel: { fontSize: 10, fontWeight: '700', color: colors.textGray, letterSpacing: 1 },
  specialRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  specialLabel: { fontSize: 9, fontWeight: '700', color: '#fde68a' },
  specialBody: { fontSize: 11, color: '#fff' },
  giftLabel: { fontSize: 9, fontWeight: '700', color: '#fef08a' },
  giftBody: { fontSize: 13, fontWeight: '800', color: '#fff' },
  gameLabel: { fontSize: 9, fontWeight: '700', color: colors.purple300 },
  gameBody: { fontSize: 12, color: '#e5e7eb', fontStyle: 'italic' },
});
