import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Alert,
  KeyboardAvoidingView, Platform, StatusBar,
} from 'react-native';
import { ChatMessage, MatchedFriend, UserProfile } from '../types';
import { colors } from '../theme';
import { getGenderSuffix } from '../utils/matchUtils';
import { fetchChatReply } from '../services/chatApi';
import ChatHeader from './chat/ChatHeader';
import MessageBubble from './chat/MessageBubble';
import ActionControlBar from './chat/ActionControlBar';
import TopDropdownMenu from './chat/TopDropdownMenu';
import ChatInputBar from './chat/ChatInputBar';
import { ViewOnceModal, CameraModal, DeleteModal } from './chat/ChatModals';

interface Props {
  userProfile: UserProfile;
  matchedFriend: MatchedFriend;
  onExit: () => void;
  onSkip: () => void;
}

const INITIAL_MESSAGES: ChatMessage[] = [
  { id: 'msg-1', sender: 'matched', text: 'Suna hai TalkieNest pe signals kabhi save nahi hotay?', timestamp: '12:04 AM' },
  { id: 'msg-2', sender: 'user', text: 'Bilkul. 90 seconds and poof. Ghost identity forever.', timestamp: '12:04 AM' },
  { id: 'msg-3', sender: 'matched', text: 'VIEW ONCE', timestamp: '12:05 AM', type: 'view-once' },
  { id: 'msg-4', sender: 'matched', text: 'Impressive. Toh phir, "Safe" zone mein move karein ya "Skip" karkay agla target?', timestamp: '12:05 AM' },
];

export default function ChatScreen({ matchedFriend, onExit, onSkip }: Props) {
  const [secondsLeft, setSecondsLeft] = useState(90);
  const [isSafeZone, setIsSafeZone] = useState(false);
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [inputText, setInputText] = useState('');
  const [showViewOnceModal, setShowViewOnceModal] = useState(false);
  const [viewOnceStatus, setViewOnceStatus] = useState<'unread' | 'opened'>('unread');
  const [modalTimer, setModalTimer] = useState(5);
  const [showMenu, setShowMenu] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [coinBalance, setCoinBalance] = useState(420);
  const [showDeleteOverlay, setShowDeleteOverlay] = useState(false);
  const [deleteActionType, setDeleteActionType] = useState<'me' | 'everyone' | null>(null);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const scrollRef = useRef<ScrollView>(null);

  const friendDisplayId = `${matchedFriend.name}${getGenderSuffix(matchedFriend.gender)}`;

  useEffect(() => {
    if (isSafeZone || secondsLeft <= 0) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          Alert.alert('Time\'s up!', 'Ghost protocol initiated. Connection wiped.', [{ text: 'OK', onPress: onExit }]);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [secondsLeft, isSafeZone, onExit]);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages, isEncrypting]);

  useEffect(() => {
    if (!showViewOnceModal || modalTimer <= 0) {
      if (showViewOnceModal && modalTimer === 0) {
        setShowViewOnceModal(false);
        setViewOnceStatus('opened');
      }
      return;
    }
    const t = setTimeout(() => setModalTimer((p) => p - 1), 1000);
    return () => clearTimeout(t);
  }, [showViewOnceModal, modalTimer]);

  const handleOpenViewOnce = useCallback(() => {
    if (viewOnceStatus === 'opened') return;
    setModalTimer(5);
    setShowViewOnceModal(true);
  }, [viewOnceStatus]);

  const handleSendMessage = async () => {
    if (!inputText.trim() || isEncrypting) return;
    if (/\d/.test(inputText)) {
      setErrorMessage('⚠️ Security Alert: Numeric digits are blocked to prevent sharing phone numbers!');
      setTimeout(() => setErrorMessage(''), 4500);
      return;
    }
    const userMsgText = inputText;
    setInputText('');
    setErrorMessage('');
    setShowPlusMenu(false);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = { id: `msg-user-${Date.now()}`, sender: 'user', text: userMsgText, timestamp: timeStr };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setIsEncrypting(true);
    const replyText = await fetchChatReply(updated, friendDisplayId, matchedFriend.interests);
    setMessages((prev) => [...prev, {
      id: `msg-matched-${Date.now()}`,
      sender: 'matched',
      text: replyText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);
    setIsEncrypting(false);
  };

  const handleAgreeContinue = () => {
    setIsSafeZone(true);
    setMessages((prev) => [...prev, {
      id: `msg-sys-${Date.now()}`,
      sender: 'system',
      text: '🔒 SAFE ZONE CONNECTED: Both identities agreed to save this channel. Timer locked.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);
  };

  const executeDelete = () => {
    if (deleteActionType === 'everyone') {
      setIsEncrypting(true);
      setTimeout(() => {
        Alert.alert('Wiped!', 'Conversation deleted for everyone.', [{ text: 'OK', onPress: onExit }]);
      }, 1500);
    } else {
      setMessages([]);
      setShowDeleteOverlay(false);
      Alert.alert('Cleared', 'Conversation history cleared locally.');
    }
  };

  const sendSpecialMessage = (prefix: string, payload: string) => {
    if (prefix === '[GIFT]' && coinBalance < 50) return;
    if (prefix === '[GIFT]') setCoinBalance((p) => p - 50);

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [...prev, { id: `msg-spec-${Date.now()}`, sender: 'user', text: `${prefix} ${payload}`, timestamp: timeStr }]);
    setShowPlusMenu(false);
    setIsEncrypting(true);
    setTimeout(() => {
      const replies: Record<string, string> = {
        '[AUDIO]': '🎙️ Suna mene! Disappearing audio perfectly scrambled.',
        '[LOCATION]': '📍 Secure location marker received.',
        '[GIFT]': '💰 Aww shukriya! Itne saare coins dene ke liye!',
        '[GAME]': '🔥 Challenge accepted! Maza aa gaya!',
      };
      setMessages((prev) => [...prev, {
        id: `msg-reply-${Date.now()}`,
        sender: 'matched',
        text: replies[prefix] || 'Arey waah! Yeh protocol sahi hai.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
      setIsEncrypting(false);
    }, 1600);
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar barStyle="light-content" backgroundColor={colors.chatBg} />

      <ChatHeader
        friendDisplayId={friendDisplayId}
        interests={matchedFriend.interests}
        secondsLeft={secondsLeft}
        isSafeZone={isSafeZone}
        showMenu={showMenu}
        onExit={onExit}
        onToggleMenu={() => setShowMenu(!showMenu)}
      />

      <TopDropdownMenu
        visible={showMenu}
        onViewOnce={() => { handleOpenViewOnce(); setShowMenu(false); }}
        onDeleteMe={() => { setDeleteActionType('me'); setShowDeleteOverlay(true); setShowMenu(false); }}
        onDeleteEveryone={() => { setDeleteActionType('everyone'); setShowDeleteOverlay(true); setShowMenu(false); }}
        onReport={() => { Alert.alert('Reported', 'User reported. Coordinates scrambled!'); onSkip(); }}
      />

      <ScrollView ref={scrollRef} style={styles.messages} contentContainerStyle={styles.messagesContent} keyboardShouldPersistTaps="handled">
        {messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            viewOnceStatus={viewOnceStatus}
            onOpenViewOnce={handleOpenViewOnce}
          />
        ))}
        {isEncrypting && (
          <View style={styles.typing}>
            <Text style={styles.typingText}>{friendDisplayId} is encrypting...</Text>
          </View>
        )}
      </ScrollView>

      <ActionControlBar isSafeZone={isSafeZone} onSkip={onSkip} onAgree={handleAgreeContinue} />

      <ChatInputBar
        inputText={inputText}
        errorMessage={errorMessage}
        showPlusMenu={showPlusMenu}
        coinBalance={coinBalance}
        canSend={!!inputText.trim() && !isEncrypting}
        onChangeText={setInputText}
        onTogglePlusMenu={() => setShowPlusMenu(!showPlusMenu)}
        onSend={handleSendMessage}
        onOpenCamera={() => setShowCameraModal(true)}
        onSendSpecial={sendSpecialMessage}
        onUseIcebreaker={(text) => { setInputText(text); setShowPlusMenu(false); }}
      />

      <ViewOnceModal visible={showViewOnceModal} modalTimer={modalTimer} friendDisplayId={friendDisplayId} />
      <CameraModal
        visible={showCameraModal}
        coinBalance={coinBalance}
        onClose={() => setShowCameraModal(false)}
        onLoadCoins={() => { setCoinBalance((p) => p + 500); Alert.alert('Loaded', '💰 +500 Sikka added!'); }}
      />
      <DeleteModal
        visible={showDeleteOverlay}
        deleteType={deleteActionType}
        onClose={() => setShowDeleteOverlay(false)}
        onConfirm={executeDelete}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.chatBg },
  messages: { flex: 1 },
  messagesContent: { padding: 16, paddingBottom: 140 },
  typing: {
    alignSelf: 'flex-start', backgroundColor: '#121924', padding: 10,
    borderRadius: 16, borderTopLeftRadius: 4, borderWidth: 1, borderColor: colors.chatBorder,
  },
  typingText: { fontSize: 11, color: colors.emerald400 },
});
