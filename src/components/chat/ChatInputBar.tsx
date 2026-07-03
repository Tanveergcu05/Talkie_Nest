import React from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  KeyboardAvoidingView, 
  Platform 
} from 'react-native';
import { Plus, Send, Camera, Sparkles, Mic, MapPin, Gamepad2, Gift } from 'lucide-react-native';

interface ChatInputBarProps {
  inputText: string;
  setInputText: (text: string) => void;
  onSendMessage: () => void;
  showPlusMenu: boolean;
  setShowPlusMenu: (show: boolean) => void;
  coinBalance: number;
  onSendSpecialMessage: (typePrefix: string, text: string) => void;
  onCameraPress: () => void;
  errorMessage: string;
}

export default function ChatInputBar({
  inputText,
  setInputText,
  onSendMessage,
  showPlusMenu,
  setShowPlusMenu,
  coinBalance,
  onSendSpecialMessage,
  onCameraPress,
  errorMessage
}: ChatInputBarProps) {
  
  const ICEBREAKERS = [
    "Suna hai ephemeral chats me dil ki baat asani se nikal jati hai. True?",
    "If our chat vanishes in 90 seconds, what is one thing we must remember?",
    "Chai vs Coffee? The ultimate test of peer compatibility!",
  ];

  const TRUTH_DARES = [
    "Truth: What is the most embarrassing nickname you have ever had?",
    "Dare: Send your favorite song's lyrics right now!",
    "Truth: What is your secret green-flag in a companion?",
  ];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      style={styles.absoluteBottom}
    >
      {/* 1. Premium Extra Tools Attachment Menu Panel */}
      {showPlusMenu && (
        <View style={styles.plusMenuContainer}>
          <View style={styles.menuHeaderRow}>
            <View style={styles.flexRowCenter}>
              <Sparkles color="#f43f5e" size={14} style={styles.miniIconSpace} />
              <Text style={styles.menuTitleText}>PREMIUM EPHEMERAL TOOLS</Text>
            </View>
            <Text style={styles.walletText}>Wallet: {coinBalance} Sikka</Text>
          </View>

          {/* Core Action Grid Icons Rows */}
          <View style={styles.gridRow}>
            <TouchableOpacity 
              style={styles.gridItem}
              onPress={() => onSendSpecialMessage('[AUDIO]', 'Ephemeral Voice Capsule (0:04)')}
            >
              <View style={[styles.iconCircle, styles.bgAmber]}>
                <Mic color="#fbbf24" size={18} />
              </View>
              <Text style={styles.gridLabel}>Voice Note</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.gridItem}
              onPress={() => onSendSpecialMessage('[LOCATION]', 'Secure Ephemeral Signal Node')}
            >
              <View style={[styles.iconCircle, styles.bgCyan]}>
                <MapPin color="#22d3ee" size={18} />
              </View>
              <Text style={styles.gridLabel}>Send Loc</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.gridItem}
              onPress={() => {
                const randomChallenge = TRUTH_DARES[Math.floor(Math.random() * TRUTH_DARES.length)];
                onSendSpecialMessage('[GAME]', randomChallenge);
              }}
            >
              <View style={[styles.iconCircle, styles.bgIndigo]}>
                <Gamepad2 color="#818cf8" size={18} />
              </View>
              <Text style={styles.gridLabel}>Play Game</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.gridItem}
              onPress={() => onSendSpecialMessage('[GIFT]', 'Sent you a Golden Envelope with 50 Sikka!')}
            >
              <View style={[styles.iconCircle, styles.bgYellow]}>
                <Gift color="#facc15" size={18} />
              </View>
              <Text style={styles.gridLabel}>Send Sikka</Text>
            </TouchableOpacity>
          </View>

          {/* Quick Conversation Icebreaker Accelerator Box */}
          <View style={styles.icebreakerBox}>
            <Text style={styles.icebreakerTag}>ICEBREAKER:</Text>
            <Text style={styles.icebreakerText} numberOfLines={1}>"{ICEBREAKERS[0]}"</Text>
            <TouchableOpacity 
              style={styles.useChatButton}
              onPress={() => {
                setInputText(ICEBREAKERS[0]);
                setShowPlusMenu(false);
              }}
            >
              <Text style={styles.useChatText}>USE</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 2. Numeric Validation Realtime Alert Banner */}
      {errorMessage ? (
        <View style={styles.errorAlertBanner}>
          <Text style={styles.errorAlertText}>{errorMessage}</Text>
        </View>
      ) : null}

      {/* 3. Main Input Standard Row Elements */}
      <View style={styles.inputActionBarRow}>
        <TouchableOpacity 
          style={[styles.plusToggleButton, showPlusMenu && styles.plusActiveState]}
          onPress={() => setShowPlusMenu(!showPlusMenu)}
          activeOpacity={0.8}
        >
          <Plus color={showPlusMenu ? '#f43f5e' : '#e5e7eb'} size={20} style={showPlusMenu ? styles.rotateIcon : null} />
        </TouchableOpacity>

        <View style={styles.inputContainerField}>
          <TextInput
            style={styles.textInputFieldStyle}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Paighaam likhain..."
            placeholderTextColor="#6b7280"
            autoCorrect={false}
          />
          <TouchableOpacity 
            style={styles.cameraEmbedButton}
            onPress={onCameraPress}
          >
            <Camera color="#ff4c62" size={18} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity 
          style={[styles.sendActionButton, !inputText.trim() ? styles.sendDisabled : styles.sendEnabled]}
          onPress={onSendMessage}
          disabled={!inputText.trim()}
          activeOpacity={0.8}
        >
          <Send color="#ffffff" size={16} />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  absoluteBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#111722',
    borderTopWidth: 1,
    borderTopColor: '#1b2536',
    padding: 12,
  },
  plusMenuContainer: {
    backgroundColor: '#172030',
    borderWidth: 1,
    borderColor: '#233148',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  menuHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#233148',
    paddingBottom: 8,
    marginBottom: 12,
  },
  flexRowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniIconSpace: {
    marginRight: 6,
  },
  menuTitleText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#e5e7eb',
  },
  walletText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#6b7280',
  },
  gridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  gridItem: {
    alignItems: 'center',
    width: '22%',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  bgAmber: { backgroundColor: 'rgba(251, 191, 36, 0.1)' },
  bgCyan: { backgroundColor: 'rgba(34, 211, 238, 0.1)' },
  bgIndigo: { backgroundColor: 'rgba(129, 140, 248, 0.1)' },
  bgYellow: { backgroundColor: 'rgba(250, 204, 21, 0.1)' },
  gridLabel: {
    fontSize: 10,
    color: '#9ca3af',
    fontWeight: '600',
  },
  icebreakerBox: {
    backgroundColor: '#121824',
    padding: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  icebreakerTag: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#ff4c62',
    marginRight: 6,
  },
  icebreakerText: {
    fontSize: 11,
    color: '#9ca3af',
    fontStyle: 'italic',
    flex: 1,
    marginRight: 8,
  },
  useChatButton: {
    backgroundColor: '#ff4c62',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  useChatText: {
    fontSize: 9,
    fontWeight: 'extrabold',
    color: '#ffffff',
  },
  errorAlertBanner: {
    backgroundColor: 'rgba(159, 18, 57, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    marginBottom: 10,
  },
  errorAlertText: {
    fontSize: 11,
    color: '#fecdd3',
    lineHeight: 15,
  },
  inputActionBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  plusToggleButton: {
    width: 40,
    height: 40,
    backgroundColor: '#1b2536',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusActiveState: {
    borderColor: 'rgba(244, 63, 94, 0.3)',
    borderWidth: 1,
  },
  rotateIcon: {
    transform: [{ rotate: '45deg' }],
  },
  inputContainerField: {
    flex: 1,
    height: 40,
    backgroundColor: '#1a2333',
    borderWidth: 1,
    borderColor: '#26344d',
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  textInputFieldStyle: {
    flex: 1,
    height: '100%',
    color: '#e5e7eb',
    fontSize: 14,
    padding: 0,
  },
  cameraEmbedButton: {
    padding: 4,
    marginLeft: 6,
  },
  sendActionButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendEnabled: {
    backgroundColor: '#ff4260',
  },
  sendDisabled: {
    backgroundColor: '#1f2937',
    opacity: 0.4,
  },
});