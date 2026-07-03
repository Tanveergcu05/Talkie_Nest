import React, { useState, useRef } from 'react';
import { StyleSheet, View, SafeAreaView, FlatList, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import ChatHeader from '../components/chat/ChatHeader';
import ChatBubble from '../components/chat/ChatBubble';
import InputArea from '../components/chat/InputArea';
import TopDropdownMenu from '../components/modals/TopDropdownMenu';
import ViewOnceModal from '../components/modals/ViewOnceModal';
import PremiumModal from '../components/modals/PremiumModal';

// Mock Interfaces matching prior specifications
interface Message {
  id: string;
  sender: 'me' | 'peer';
  text?: string;
  timestamp: string;
  isEphemeral: boolean;
  viewOnceTriggered?: boolean;
  mediaType?: 'image' | 'audio';
}

export default function ChatScreen() {
  // Modal Visibility States
  const [menuVisible, setMenuVisible] = useState(false);
  const [viewOnceVisible, setViewOnceVisible] = useState(false);
  const [premiumVisible, setPremiumVisible] = useState(false);

  // Functional Core States
  const [coinBalance, setCoinBalance] = useState(150); // Initial Sikka Balance
  const [isTyping, setIsTyping] = useState(false);

  // Local Chat Logs State Array
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      sender: 'peer',
      text: 'Assalam-o-Alaikum! Did you inspect the node security keys yet?',
      timestamp: '14:02',
      isEphemeral: false,
    },
    {
      id: '2',
      sender: 'me',
      text: 'Walaikum Assalam. Yes, running on an ephemeral socket right now.',
      timestamp: '14:03',
      isEphemeral: false,
    },
    {
      id: '3',
      sender: 'peer',
      timestamp: '14:05',
      isEphemeral: true,
      mediaType: 'image',
      viewOnceTriggered: false,
    },
  ]);

  const flatListRef = useRef<FlatList>(null);

  // Core Actions & State Changers
  const handleSendMessage = (text: string) => {
    const newMessage: Message = {
      id: Date.now().toString(),
      sender: 'me',
      text: text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
      isEphemeral: false,
    };
    
    setMessages((prev) => [...prev, newMessage]);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const handleSendViewOnce = () => {
    // Check if user has enough coin balance to deploy premium media asset
    if (coinBalance < 25) {
      setPremiumVisible(true);
      return;
    }

    // Deduct 25 coins for view-once allocation
    setCoinBalance((prev) => prev - 25);

    const newViewOnceMessage: Message = {
      id: Date.now().toString(),
      sender: 'me',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
      isEphemeral: true,
      mediaType: 'image',
      viewOnceTriggered: false,
    };

    setMessages((prev) => [...prev, newViewOnceMessage]);
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const handleMediaPress = (messageId: string) => {
    setMessages((prevMessages) =>
      prevMessages.map((msg) => {
        if (msg.id === messageId) {
          if (msg.viewOnceTriggered) {
            Alert.alert('Expired Node', 'This secure payload signature has already been destroyed.');
            return msg;
          }
          // Launch explosion counter overlay
          setViewOnceVisible(true);
          return { ...msg, viewOnceTriggered: true };
        }
        return msg;
      })
    );
  };

  const handleClearChat = () => {
    setMessages([]);
    Alert.alert('Logs Purged', 'All localized ephemeral trace packets have been cleared.');
  };

  const handleRechargeWallet = () => {
    setCoinBalance((prev) => prev + 500);
    Alert.alert('Wallet Success', '+500 Sikka Coins credited to your secure node.');
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* 1. Header Navigation Node */}
      <ChatHeader 
        peerName="Alpha_Peer_01" 
        onMenuPress={() => setMenuVisible(true)} 
      />

      {/* 2. Scrollable Log Stream Grid */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ChatBubble
            sender={item.sender}
            text={item.text}
            timestamp={item.timestamp}
            isEphemeral={item.isEphemeral}
            mediaType={item.mediaType}
            viewOnceTriggered={item.viewOnceTriggered}
            onMediaPress={() => handleMediaPress(item.id)}
          />
        )}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
      />

      {/* 3. Input Footnotes Controller Panel */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <InputArea 
          onSendMessage={handleSendMessage} 
          onSendViewOnce={handleSendViewOnce} 
        />
      </KeyboardAvoidingView>

      {/* 4. Modular Interactive Modal Blocks */}
      <TopDropdownMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        onClearChat={handleClearChat}
        onOpenPremium={() => setPremiumVisible(true)}
        onTriggerSafetyNotice={() => Alert.alert('Privacy Guard', 'End-to-End Encrypted Node active. Screen captures generate peer triggers.')}
      />

      <ViewOnceModal
        visible={viewOnceVisible}
        onClose={() => setViewOnceVisible(false)}
      />

      <PremiumModal
        visible={premiumVisible}
        onClose={() => setPremiumVisible(false)}
        coinBalance={coinBalance}
        onBuyCoins={handleRechargeWallet}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070a0f', // Deep space background canvas
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 4,
  },
});