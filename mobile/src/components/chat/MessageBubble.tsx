import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Heart, Volume2, MapPin, Gift,
} from 'lucide-react-native';
import { ChatMessage } from '../../types';
import { colors } from '../../theme';

interface Props {
  message: ChatMessage;
  viewOnceStatus: 'unread' | 'opened';
  onOpenViewOnce: () => void;
}

export default function MessageBubble({ message, viewOnceStatus, onOpenViewOnce }: Props) {
  if (message.sender === 'system') {
    return (
      <View style={styles.systemWrap}>
        <Text style={styles.systemText}>{message.text}</Text>
      </View>
    );
  }

  const isUser = message.sender === 'user';

  if (message.type === 'view-once') {
    return (
      <TouchableOpacity
        onPress={onOpenViewOnce}
        style={[styles.col, isUser ? styles.right : styles.left]}
        disabled={viewOnceStatus === 'opened'}
      >
        <View style={[styles.viewOnceCard, viewOnceStatus === 'opened' && styles.viewOnceOpened]}>
          <Heart size={48} color={colors.primary} fill={viewOnceStatus === 'unread' ? colors.primary : 'transparent'} />
          <Text style={styles.viewOnceLabel}>{viewOnceStatus === 'unread' ? 'VIEW ONCE' : 'OPENED ✓'}</Text>
        </View>
        <Text style={styles.timestamp}>{message.timestamp}</Text>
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
    <View style={[styles.col, isUser ? styles.right : styles.left]}>
      {isUser ? (
        <LinearGradient colors={['#ff6050', '#ff4260']} style={styles.userBubble}>
          {content}
        </LinearGradient>
      ) : (
        <View style={styles.peerBubble}>{content}</View>
      )}
      <Text style={styles.timestamp}>{message.timestamp}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  col: { maxWidth: '80%', marginBottom: 12 },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  systemWrap: { alignItems: 'center', marginVertical: 8 },
  systemText: {
    fontSize: 10, color: colors.emerald400, backgroundColor: 'rgba(6,78,59,0.4)',
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999,
    borderWidth: 1, borderColor: 'rgba(6,95,70,0.5)', fontWeight: '700',
  },
  userBubble: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderTopRightRadius: 4 },
  peerBubble: {
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16, borderTopLeftRadius: 4,
    backgroundColor: colors.chatBubblePeer, borderWidth: 1, borderColor: '#212b3c',
  },
  userText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  peerText: { color: '#e5e7eb', fontSize: 14, lineHeight: 20 },
  timestamp: { fontSize: 9, color: '#6b7280', marginTop: 4, paddingHorizontal: 4 },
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
