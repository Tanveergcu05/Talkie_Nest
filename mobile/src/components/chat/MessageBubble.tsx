import React from 'react';
import { View, Text, TouchableOpacity, Pressable, StyleSheet, Image } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Heart, Volume2, MapPin, Gift, Eye, Play } from 'lucide-react-native';
import { ChatMessage } from '../../types';
import { colors } from '../../theme';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../../theme/chatThemes';

interface Props {
  message: ChatMessage;
  theme?: ChatTheme;
  isSelected?: boolean;
  selectionMode?: boolean;
  onOpenViewOnce: (message: ChatMessage) => void;
  onLongPress?: () => void;
  onPress?: () => void;
}

function isViewOnceOpened(message: ChatMessage): boolean {
  return message.viewOnceState === 'viewed' || !!message.readAt || message.text === 'VIEW ONCE';
}

export default function MessageBubble({
  message, theme = DEFAULT_CHAT_THEME, isSelected,
  selectionMode, onOpenViewOnce, onLongPress, onPress,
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

  if (message.type === 'image') {
    const isVideo = message.mediaType === 'video';
    return (
      <Pressable onPress={onPress} onLongPress={onLongPress}>
        <View style={[styles.col, isUser ? styles.right : styles.left, isSelected && styles.selected]}>
          {isVideo ? (
            <View style={[styles.chatImage, styles.videoPlaceholder]}>
              <Play size={32} color="#fff" fill="#fff" />
              <Text style={styles.videoLabel}>Video</Text>
            </View>
          ) : (
            <Image source={{ uri: message.text }} style={styles.chatImage} resizeMode="cover" />
          )}
          {!selectionMode && <Text style={styles.timestamp}>{message.timestamp}</Text>}
        </View>
      </Pressable>
    );
  }

  if (message.type === 'view-once') {
    const showPreview = isUser && !opened;
    const isVideo = message.mediaType === 'video';
    if (showPreview) {
      return (
        <Pressable onPress={onPress} onLongPress={onLongPress}>
          <View style={[styles.col, styles.right, isSelected && styles.selected]}>
            <View style={styles.viewOncePreviewWrap}>
              {isVideo ? (
                <View style={[styles.chatImage, styles.videoPlaceholder]}>
                  <Play size={28} color="#fff" fill="#fff" />
                </View>
              ) : (
                <Image source={{ uri: message.text }} style={styles.chatImage} resizeMode="cover" />
              )}
              <View style={styles.viewOnceBadge}>
                <Eye size={14} color="#fff" />
                <Text style={styles.viewOnceBadgeText}>1</Text>
              </View>
            </View>
            {!selectionMode && <Text style={styles.timestamp}>{message.timestamp}</Text>}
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
        <View style={[styles.viewOnceCard, opened && styles.viewOnceOpened]}>
          {isVideo ? (
            <Play size={40} color={colors.primary} fill={!opened ? colors.primary : 'transparent'} />
          ) : (
            <Heart size={48} color={colors.primary} fill={!opened ? colors.primary : 'transparent'} />
          )}
          <Text style={styles.viewOnceLabel}>
            {opened ? 'OPENED ✓' : isVideo ? 'VIEW ONCE VIDEO' : 'VIEW ONCE'}
          </Text>
        </View>
        {!selectionMode && <Text style={styles.timestamp}>{message.timestamp}</Text>}
      </TouchableOpacity>
    );
  }

  const text = message.text;
  let content: React.ReactNode = (
    <Text style={isUser ? styles.userText : styles.peerText}>{text}</Text>
  );

  if (text.startsWith('[AUDIO]')) {
    content = (
      <View style={styles.specialRow}>
        <Volume2 size={16} color="#fde68a" />
        <View>
          <Text style={styles.specialLabel}>DISAPPEARING VOICE</Text>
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
            {content}
          </LinearGradient>
        ) : (
          <View style={[styles.peerBubble, { backgroundColor: theme.peerBubble, borderColor: theme.border }]}>
            {content}
          </View>
        )}
        {!selectionMode && <Text style={styles.timestamp}>{message.timestamp}</Text>}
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
    fontSize: 10, color: colors.emerald400, backgroundColor: 'rgba(6,78,59,0.4)',
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999,
    borderWidth: 1, borderColor: 'rgba(6,95,70,0.5)', fontWeight: '700',
  },
  userBubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderTopRightRadius: 4 },
  peerBubble: {
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderTopLeftRadius: 4,
    borderWidth: 1,
  },
  userText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  peerText: { color: '#e5e7eb', fontSize: 14, lineHeight: 20 },
  timestamp: { fontSize: 9, color: '#6b7280', marginTop: 4, paddingHorizontal: 4 },
  chatImage: {
    width: 200, height: 200, borderRadius: 16,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
  },
  videoPlaceholder: {
    backgroundColor: '#1a2333', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  videoLabel: { color: '#e5e7eb', fontSize: 11, fontWeight: '700' },
  viewOncePreviewWrap: { position: 'relative' },
  viewOnceBadge: {
    position: 'absolute', bottom: 8, left: 8,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12,
  },
  viewOnceBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  viewOnceCard: {
    width: 160, height: 160, backgroundColor: '#161f30', borderRadius: 24,
    borderWidth: 1, borderColor: 'rgba(244,63,94,0.2)',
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
