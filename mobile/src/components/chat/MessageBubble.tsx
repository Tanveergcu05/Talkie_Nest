import React from 'react';
import { View, TouchableOpacity, Pressable, StyleSheet } from 'react-native';
import { Text } from '../ui/AppText';
import { LinearGradient } from 'expo-linear-gradient';
import { Heart, Volume2, MapPin, Gift, Eye, Play, Check, CheckCheck, Clock, RotateCcw } from 'lucide-react-native';
import { ChatMessage } from '../../types';
import { themedStyles, type AppColorPalette, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../../theme/chatThemes';
import ProtectedChatImage from './ProtectedChatImage';
import { isMediaRef } from '../../utils/mediaUrl';

interface Props {
  message: ChatMessage;
  theme?: ChatTheme;
  isSelected?: boolean;
  selectionMode?: boolean;
  onOpenViewOnce: (message: ChatMessage) => void;
  onOpenMedia?: (message: ChatMessage) => void;
  /** Stable callbacks (take the message) so React.memo can skip unchanged bubbles. */
  onLongPress?: (id: string) => void;
  onPress?: (message: ChatMessage) => void;
  onRetry?: (message: ChatMessage) => void;
}

function isViewOnceOpened(message: ChatMessage): boolean {
  return message.viewOnceState === 'viewed' || !!message.readAt || message.text === 'VIEW ONCE';
}

/** In this phone's own time zone. The server's text is in the time zone of the server. */
function messageTime(message: ChatMessage): string {
  const at = message.createdAt ? new Date(message.createdAt) : null;
  if (!at || Number.isNaN(at.getTime())) return message.timestamp;
  return at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function MessageMeta({
  message, theme, onRetry,
}: {
  message: ChatMessage;
  theme: ChatTheme;
  onRetry?: (message: ChatMessage) => void;
}) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const isUser = message.sender === 'user';
  if (!isUser) {
    return (
      <View style={styles.metaRow}>
        <Text style={[styles.timestamp, { color: theme.mutedText }]}>{messageTime(message)}</Text>
      </View>
    );
  }

  if (message.status === 'pending') {
    return (
      <View style={styles.metaRow}>
        <Clock size={12} color={theme.mutedText} />
        <Text style={[styles.timestamp, { color: theme.mutedText }]}>Pending</Text>
      </View>
    );
  }

  if (message.status === 'failed') {
    return (
      <TouchableOpacity
        style={styles.metaRow}
        onPress={() => onRetry?.(message)}
        hitSlop={8}
        activeOpacity={0.7}
      >
        <RotateCcw size={12} color={colors.red500} />
        <Text style={styles.failedHint}>Not sent · Tap to retry</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.metaRow}>
      <Text style={[styles.timestamp, { color: theme.mutedText }]}>{messageTime(message)}</Text>
      <View style={styles.tick}>
        {message.status === 'seen'
          ? <CheckCheck size={16} strokeWidth={2.5} color={colors.primary} />
          : <Check size={16} strokeWidth={2.5} color={theme.mutedText} />}
      </View>
    </View>
  );
}

function ReplyQuote({ replyTo, isUser }: { replyTo: NonNullable<ChatMessage['replyTo']>; isUser: boolean }) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  return (
    <View style={[styles.replyQuote, isUser ? styles.replyQuoteUser : styles.replyQuotePeer]}>
      <Text style={[styles.replyQuoteName, isUser ? styles.replyQuoteNameUser : styles.replyQuoteNamePeer]}>
        {replyTo.sender === 'user' ? 'You' : 'Them'}
      </Text>
      <Text style={[styles.replyQuoteText, isUser ? styles.replyQuoteTextUser : styles.replyQuoteTextPeer]} numberOfLines={2}>{isMediaRef(replyTo.text) ? 'Photo' : replyTo.text}</Text>
    </View>
  );
}

function ChatMedia({ uri, isVideo, onOpen }: { uri: string; isVideo: boolean; onOpen?: () => void }) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  if (isVideo) {
    return (
      <Pressable onPress={onOpen} disabled={!onOpen} style={styles.mediaTap}>
        {/* No player here: phones have only a few video decoders, and a chat can hold many videos. */}
        <View style={[styles.chatImage, styles.videoTile]} />
        <View style={styles.playOverlay} pointerEvents="none">
          <View style={styles.playCircle}>
            <Play size={28} color={colors.white} fill={colors.white} />
          </View>
        </View>
      </Pressable>
    );
  }
  return (
    <ProtectedChatImage
      uri={uri}
      style={styles.chatImage}
      resizeMode="cover"
      onPress={onOpen}
    />
  );
}

function MessageBubble({
  message, theme = DEFAULT_CHAT_THEME, isSelected,
  selectionMode, onOpenViewOnce, onOpenMedia, onLongPress: onLongPressMessage, onPress: onPressMessage, onRetry,
}: Props) {
  const onPress = onPressMessage ? () => onPressMessage(message) : undefined;
  const onLongPress = onLongPressMessage ? () => onLongPressMessage(message.id) : undefined;
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  if (message.sender === 'system') {
    return (
      <View style={styles.systemWrap}>
        <Text style={styles.systemText}>
          {message.text}
        </Text>
      </View>
    );
  }

  const isUser = message.sender === 'user';
  const opened = isViewOnceOpened(message);
  const specialOnLightPeer = !isUser && theme.mode === 'light';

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
                  <Volume2 size={16} color={colors.white} />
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
          {!selectionMode && <MessageMeta message={message} theme={theme} onRetry={onRetry} />}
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
                <Eye size={14} color={colors.white} />
                <Text style={styles.viewOnceBadgeText}>1</Text>
              </View>
            </View>
            {!selectionMode && <Text style={[styles.timestamp, { color: theme.mutedText }]}>{messageTime(message)}</Text>}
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
        {!selectionMode && <Text style={[styles.timestamp, { color: theme.mutedText }]}>{messageTime(message)}</Text>}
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
        <Volume2 size={16} color={specialOnLightPeer ? colors.primary : colors.onGradientAccent} />
        <View>
          <Text style={[styles.specialLabel, specialOnLightPeer && styles.specialLabelLight]}>AUDIO</Text>
          <Text style={[styles.specialBody, specialOnLightPeer && styles.specialBodyLight]}>
            {text.replace('[AUDIO]', '').trim()}
          </Text>
        </View>
      </View>
    );
  } else if (text.startsWith('[LOCATION]')) {
    content = (
      <View style={styles.specialRow}>
        <MapPin size={16} color={specialOnLightPeer ? colors.primary : colors.cyan300} />
        <View>
          <Text style={[
            styles.specialLabel,
            { color: specialOnLightPeer ? colors.primary : colors.cyan300 },
          ]}>
            ENCRYPTED NODE MAP
          </Text>
          <Text style={[styles.specialBody, specialOnLightPeer && styles.specialBodyLight]}>
            {text.replace('[LOCATION]', '').trim()}
          </Text>
        </View>
      </View>
    );
  } else if (text.startsWith('[GIFT]')) {
    content = (
      <View style={styles.specialRow}>
        <Gift size={24} color={specialOnLightPeer ? colors.goldText : colors.onGradientGold} />
        <View>
          <Text style={[styles.giftLabel, specialOnLightPeer && styles.giftLabelLight]}>COIN TRANSFER</Text>
          <Text style={[styles.giftBody, specialOnLightPeer && styles.giftBodyLight]}>
            {text.replace('[GIFT]', '').trim()}
          </Text>
        </View>
      </View>
    );
  } else if (text.startsWith('[GAME]')) {
    content = (
      <View>
        <Text style={[styles.gameLabel, specialOnLightPeer && styles.gameLabelLight]}>TRUTH OR DARE</Text>
        <Text style={[styles.gameBody, specialOnLightPeer && styles.gameBodyLight]}>
          &quot;{text.replace('[GAME]', '').trim()}&quot;
        </Text>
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
        {!selectionMode && <MessageMeta message={message} theme={theme} onRetry={onRetry} />}
      </View>
    </Pressable>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  col: { maxWidth: '80%', marginBottom: 12 },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  selected: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  systemWrap: { alignItems: 'center', marginVertical: 8 },
  systemText: {
    fontSize: fontSizes.xs,
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999,
    borderWidth: 1, fontWeight: '700',
    color: colors.successText, backgroundColor: colors.successBg, borderColor: colors.successBorder,
  },
  userBubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderTopRightRadius: 4 },
  peerBubble: {
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderTopLeftRadius: 4,
    borderWidth: 1,
  },
  userText: { color: colors.white, fontSize: fontSizes.sm, lineHeight: 20 },
  peerText: { fontSize: fontSizes.sm, lineHeight: 20 },
  timestamp: { fontSize: fontSizes.xs, marginTop: 4, paddingHorizontal: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  /** On the line of the time, clear of the edge: it looked cut in half there. */
  tick: { width: 18, height: 16, marginTop: 4, marginRight: 4, alignItems: 'center', flexShrink: 0 },
  failedHint: { fontSize: fontSizes.xs, color: colors.red500, fontWeight: '600' },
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
  replyQuoteName: { fontSize: fontSizes.xs, fontWeight: '800' },
  replyQuoteNameUser: { color: colors.onGradientAccent },
  replyQuoteNamePeer: { color: colors.primary },
  replyQuoteText: { fontSize: fontSizes.xs, marginTop: 1 },
  replyQuoteTextUser: { color: 'rgba(255,255,255,0.9)' },
  replyQuoteTextPeer: { color: colors.textGray },
  videoTile: { backgroundColor: '#1e293b' },
  chatImage: {
    width: 200, height: 200, borderRadius: 16,
    borderWidth: 1, borderColor: colors.modalBorder,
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
  audioFallbackTextUser: { color: colors.white, fontSize: fontSizes.sm, fontWeight: '700' },
  audioFallbackTextPeer: { color: colors.textDark, fontSize: fontSizes.sm, fontWeight: '700' },
  viewOncePreviewWrap: { position: 'relative' },
  viewOnceBadge: {
    position: 'absolute', bottom: 8, left: 8,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12,
  },
  viewOnceBadgeText: { color: colors.white, fontSize: fontSizes.xs, fontWeight: '700' },
  viewOnceCard: {
    width: 160, height: 160, borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  viewOnceOpened: { opacity: 0.55 },
  viewOnceLabel: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.textGray, letterSpacing: 1 },
  specialRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  specialLabel: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.onGradientAccent },
  specialLabelLight: { color: colors.primary },
  specialBody: { fontSize: fontSizes.xs, color: colors.white },
  specialBodyLight: { color: colors.textDark },
  giftLabel: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.onGradientGold },
  giftLabelLight: { color: colors.goldText },
  giftBody: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.white },
  giftBodyLight: { color: colors.textDark },
  gameLabel: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.purple300 },
  gameLabelLight: { color: colors.violet600 },
  gameBody: { fontSize: fontSizes.xs, color: colors.white, fontStyle: 'italic' },
  gameBodyLight: { color: colors.textDark },
}));

export default React.memo(MessageBubble);
