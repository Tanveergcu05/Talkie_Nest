import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity } from 'react-native';
import { Volume2, MapPin, Gift, Gamepad2, Heart } from 'lucide-react-native';
import { ChatMessage } from './types';

interface MessageBubbleProps {
  msg: ChatMessage;
  viewOnceStatus: 'unread' | 'opened';
  onOpenViewOnce: () => void;
}

export default function MessageBubble({ msg, viewOnceStatus, onOpenViewOnce }: MessageBubbleProps) {
  const isUser = msg.sender === 'user';
  
  if (msg.sender === 'system') {
    return (
      <View style={styles.systemContainer}>
        <View style={styles.systemBadge}>
          <Text style={styles.systemText}>{msg.text}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.bubbleWrapper, isUser ? styles.wrapperUser : styles.wrapperMatched]}>
      
      {/* 1. View Once Media Element */}
      {msg.type === 'view-once' ? (
        <TouchableOpacity 
          onPress={onOpenViewOnce}
          disabled={viewOnceStatus === 'opened'}
          style={[
            styles.viewOnceBox, 
            viewOnceStatus === 'opened' ? styles.viewOnceOpened : styles.viewOnceUnread
          ]}
          activeOpacity={0.8}
        >
          <View style={styles.viewOnceIconCenter}>
            <Heart 
              color="#ff4c62" 
              size={32} 
              fill={viewOnceStatus === 'opened' ? 'transparent' : '#ff4c62'} 
              opacity={viewOnceStatus === 'opened' ? 0.3 : 1}
            />
          </View>
          <Text style={styles.viewOnceLabel}>
            {viewOnceStatus === 'unread' ? 'VIEW ONCE' : 'OPENED ✓'}
          </Text>
        </TouchableOpacity>
      ) : 

      /* 2. Disappearing Voice Element */
      msg.text.startsWith('[AUDIO]') ? (
        <View style={[styles.specialCard, isUser ? styles.cardUserAudio : styles.cardMatchedAudio]}>
          <View style={styles.specialRow}>
            <TouchableOpacity 
              onPress={() => alert('🎙️ Scrambled voice node stream initialized...')}
              style={styles.audioPlayButton}
            >
              <Volume2 color="#ffffff" size={16} />
            </TouchableOpacity>
            <View style={styles.specialTextGroup}>
              <Text style={styles.specialTagAudio}>DISAPPEARING VOICE</Text>
              <Text style={[styles.specialMainText, isUser ? styles.txtWhite : styles.txtAudioMatched]}>
                {msg.text.replace('[AUDIO]', '').trim()}
              </Text>
            </View>
          </View>
        </View>
      ) :

      /* 3. Encrypted GPS Node Map Element */
      msg.text.startsWith('[LOCATION]') ? (
        <View style={[styles.specialCard, isUser ? styles.cardUserLocation : styles.cardMatchedLocation]}>
          <View style={styles.specialRowAlignTop}>
            <MapPin color="#22d3ee" size={18} style={styles.specialIconSpace} />
            <View style={styles.specialTextGroup}>
              <Text style={styles.specialTagLocation}>ENCRYPTED NODE MAP</Text>
              <Text style={[styles.specialMainText, isUser ? styles.txtWhite : styles.txtLocationMatched]}>
                {msg.text.replace('[LOCATION]', '').trim()}
              </Text>
            </View>
          </View>
        </View>
      ) :

      /* 4. Coin Gift Secure Envelope Element */
      msg.text.startsWith('[GIFT]') ? (
        <View style={styles.cardGift}>
          <View style={styles.specialRow}>
            <Gift color="#fef08a" size={22} fill="#fef08a" style={styles.specialIconSpace} />
            <View style={styles.specialTextGroup}>
              <Text style={styles.specialTagGift}>COIN TRANSFER SECURED</Text>
              <Text style={styles.giftAmountText}>{msg.text.replace('[GIFT]', '').trim()}</Text>
            </View>
          </View>
        </View>
      ) :

      /* 5. Game Challenge Element */
      msg.text.startsWith('[GAME]') ? (
        <View style={[styles.specialCard, isUser ? styles.cardUserGame : styles.cardMatchedGame]}>
          <View style={styles.specialRow}>
            <Gamepad2 color="#a5b4fc" size={16} style={styles.specialIconSpace} />
            <Text style={styles.specialTagGame}>TRUTH OR DARE CHALLENGE</Text>
          </View>
          <Text style={[styles.gameBodyText, isUser ? styles.txtWhite : styles.txtGameMatched]}>
            "{msg.text.replace('[GAME]', '').trim()}"
          </Text>
        </View>
      ) : 

      /* 6. Standard Pure Encrypted Chat Text */
      (
        <View style={[
          styles.standardBubble, 
          isUser ? styles.bubbleUser : styles.bubbleMatched
        ]}>
          <Text style={[styles.standardText, isUser ? styles.txtWhite : styles.txtMatched]}>
            {msg.text}
          </Text>
        </View>
      )}

      {/* Message Timestamp Metric Footer */}
      <Text style={styles.timestampText}>{msg.timestamp}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  systemContainer: {
    alignItems: 'center',
    marginVertical: 10,
  },
  systemBadge: {
    backgroundColor: 'rgba(6, 78, 59, 0.4)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
  },
  systemText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#34d399',
  },
  bubbleWrapper: {
    marginBottom: 12,
    maxWidth: '80%',
  },
  wrapperUser: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  wrapperMatched: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  standardBubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  bubbleUser: {
    backgroundColor: '#ff4260',
    borderTopRightRadius: 0,
  },
  bubbleMatched: {
    backgroundColor: '#18202d',
    borderWidth: 1,
    borderColor: '#212b3c',
    borderTopLeftRadius: 0,
  },
  standardText: {
    fontSize: 14,
    lineHeight: 20,
  },
  txtWhite: {
    color: '#ffffff',
  },
  txtMatched: {
    color: '#e5e7eb',
  },
  timestampText: {
    fontSize: 9,
    color: '#4b5563',
    marginTop: 4,
    paddingHorizontal: 4,
  },
  viewOnceBox: {
    width: 140,
    height: 140,
    backgroundColor: '#161f30',
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  viewOnceUnread: {
    borderColor: 'rgba(244, 63, 94, 0.2)',
  },
  viewOnceOpened: {
    borderColor: '#1f2937',
    opacity: 0.55,
  },
  viewOnceIconCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  viewOnceLabel: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#9ca3af',
    letterSpacing: 1,
  },
  specialCard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  specialRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  specialRowAlignTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  audioPlayButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  specialTextGroup: {
    flexDirection: 'column',
    flexShrink: 1,
  },
  specialTagAudio: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#fde047',
    letterSpacing: 0.5,
  },
  specialMainText: {
    fontSize: 12,
    marginTop: 1,
  },
  cardUserAudio: {
    backgroundColor: '#d97706',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  cardMatchedAudio: {
    backgroundColor: '#1c2436',
    borderColor: 'rgba(245, 158, 11, 0.2)',
  },
  txtAudioMatched: {
    color: '#fef08a',
  },
  specialIconSpace: {
    marginRight: 8,
  },
  specialTagLocation: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#22d3ee',
    letterSpacing: 0.5,
  },
  cardUserLocation: {
    backgroundColor: '#0891b2',
    borderColor: 'rgba(6, 182, 212, 0.3)',
  },
  cardMatchedLocation: {
    backgroundColor: '#1c2436',
    borderColor: 'rgba(6, 182, 212, 0.2)',
  },
  txtLocationMatched: {
    color: '#cffafe',
  },
  cardGift: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 20,
    backgroundColor: '#d97706',
    borderWidth: 1,
    borderColor: 'rgba(234, 179, 8, 0.4)',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  specialTagGift: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#fef08a',
    letterSpacing: 1,
  },
  giftAmountText: {
    fontSize: 13,
    fontWeight: 'extrabold',
    color: '#ffffff',
    marginTop: 2,
  },
  cardUserGame: {
    backgroundColor: '#4f46e5',
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  cardMatchedGame: {
    backgroundColor: '#1a1f33',
    borderColor: 'rgba(99, 102, 241, 0.2)',
  },
  specialTagGame: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#a5b4fc',
    letterSpacing: 1,
  },
  gameBodyText: {
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 6,
    lineHeight: 16,
  },
  txtGameMatched: {
    color: '#c7d2fe',
  },
});