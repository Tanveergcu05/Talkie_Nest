import React, { useState, useCallback, useEffect, useRef, Suspense, lazy } from 'react';
import {
  SafeAreaProvider, SafeAreaView,
} from 'react-native-safe-area-context';
import {
  Modal, View, Text, StyleSheet, TouchableOpacity, Alert, BackHandler, ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { MessageCircle } from 'lucide-react-native';
import { AppScreen, UserProfile, MatchedFriend, SavedChatSession, ExploreIntent } from './types';
import { WelcomeScreen, LoginScreen, SignupScreen, QuickStartScreen } from './components/AuthScreens';
import ExploreScreen from './components/ExploreScreen';
import SearchingScreen from './components/SearchingScreen';
const ChatScreen = lazy(() => import('./components/ChatScreen'));
import { colors, spacing, radius } from './theme';
import { resolveApiBaseUrl } from './config';
import { loginUser, registerUser, fetchMe } from './services/authApi';
import {
  connectSocket, disconnectSocket, onSocket, offSocket, setBusy, setFree,
} from './services/socketService';
import { matchResultToFriend, reconnectToPeerDetailed } from './services/matchApi';
import { unblockUser } from './services/socketService';
import { clearToken } from './services/apiClient';
import {
  registerForPushNotifications, unregisterPushNotifications, getNotificationsEnabled,
  setupNotificationListeners, consumeInitialNotificationTap, watchPushTokenRefresh,
  PushNotificationPayload,
} from './services/notificationService';
import { MatchResult } from './services/matchApi';
import GradientButton from './components/ui/GradientButton';
import { initIapService, shutdownIapService } from './services/iapService';
import {
  UnreadMap, getUnreadMap, incrementUnread, clearUnread, totalUnread,
  appendInboxToHistory, InboxMessagePayload,
} from './services/unreadService';
import { getChatHistory } from './services/chatHistoryService';

export default function TalkieNestApp() {
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(AppScreen.WELCOME);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [matchedFriend, setMatchedFriend] = useState<MatchedFriend | null>(null);
  const [chatInitialMessages, setChatInitialMessages] = useState<import('./types').ChatMessage[] | undefined>();
  const [savedSessionId, setSavedSessionId] = useState<string | undefined>();
  const [inviteVisible, setInviteVisible] = useState(false);
  const [inviteMessage, setInviteMessage] = useState('');
  const [onlineCount, setOnlineCount] = useState(0);
  const [exploreIntent, setExploreIntent] = useState<ExploreIntent | null>(null);
  const [unreadMap, setUnreadMap] = useState<UnreadMap>({});
  const [inboxBanner, setInboxBanner] = useState<{
    friendId: string;
    name: string;
    preview: string;
    count: number;
  } | null>(null);
  const pendingNotificationRef = useRef<PushNotificationPayload | null>(null);
  const screenRef = useRef(currentScreen);
  screenRef.current = currentScreen;
  const matchedFriendRef = useRef(matchedFriend);
  matchedFriendRef.current = matchedFriend;

  const handleNotificationTap = useCallback(async (data: PushNotificationPayload) => {
    if (!userProfile) {
      pendingNotificationRef.current = data;
      return;
    }

    switch (data.type) {
      case 'chat_invite': {
        const screen = screenRef.current;
        if (screen === AppScreen.CHAT || screen === AppScreen.SEARCHING) return;
        if (screen !== AppScreen.EXPLORE) setCurrentScreen(AppScreen.EXPLORE);
        setInviteMessage(data.message || 'A user is online and wants to chat');
        setInviteVisible(true);
        break;
      }
      case 'match_found': {
        setInviteVisible(false);
        setExploreIntent(null);
        setCurrentScreen(AppScreen.SEARCHING);
        try {
          await connectSocket();
        } catch {
          // SearchingScreen will retry queue join
        }
        break;
      }
      case 'gift_received': {
        setExploreIntent({
          tab: 'profile',
          openCoins: true,
        });
        setCurrentScreen(AppScreen.EXPLORE);
        break;
      }
      case 'verification_result': {
        try {
          const profile = await fetchMe();
          if (profile) {
            setUserProfile({
              ...profile,
              isVerified: data.status === 'approved',
              verificationStatus: data.status === 'approved' ? 'approved' : 'rejected',
            });
          }
        } catch {
          // profile refresh is best-effort
        }
        setExploreIntent({
          tab: 'profile',
          verificationMessage: data.status === 'approved'
            ? 'Your identity is verified!'
            : 'Verification was not approved. You can resubmit below.',
        });
        setCurrentScreen(AppScreen.EXPLORE);
        break;
      }
      default:
        break;
    }
  }, [userProfile]);

  // Push notification tap navigation + token refresh
  useEffect(() => {
    const removeTap = setupNotificationListeners((data) => {
      handleNotificationTap(data).catch(() => {});
    });
    const removeRefresh = watchPushTokenRefresh();
    consumeInitialNotificationTap((data) => {
      handleNotificationTap(data).catch(() => {});
    }).catch(() => {});
    return () => {
      removeTap();
      removeRefresh();
    };
  }, [handleNotificationTap]);

  // Replay notification tap after login / session restore
  useEffect(() => {
    if (!userProfile || !pendingNotificationRef.current) return;
    const pending = pendingNotificationRef.current;
    pendingNotificationRef.current = null;
    handleNotificationTap(pending).catch(() => {});
  }, [userProfile, handleNotificationTap]);

  useEffect(() => {
    resolveApiBaseUrl().catch(() => {});
    initIapService().catch(() => {});
    return () => {
      disconnectSocket();
      void shutdownIapService();
    };
  }, []);

  // Restore session from saved JWT on app launch
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await resolveApiBaseUrl();
        const profile = await fetchMe();
        if (cancelled || !profile) return;
        setUserProfile(profile);
        try {
          await connectSocket();
        } catch {
          // offline UI still works
        }
        setCurrentScreen(AppScreen.EXPLORE);
        getNotificationsEnabled().then((enabled) => {
          if (enabled) registerForPushNotifications().catch(() => {});
        });
        initIapService().catch(() => {});
      } catch {
        // no saved session or server unreachable
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Presence + chat invites (only when free on Explore)
  useEffect(() => {
    if (!userProfile) return;

    const onInvite = (data: { message?: string }) => {
      const screen = screenRef.current;
      // No invites while in chat or already searching
      if (screen === AppScreen.CHAT || screen === AppScreen.SEARCHING) return;
      if (screen !== AppScreen.EXPLORE) return;
      setInviteMessage(data.message || 'A user is online and wants to chat');
      setInviteVisible(true);
    };

    const onPresence = (data: { onlineCount?: number; freeCount?: number }) => {
      if (typeof data.onlineCount === 'number') setOnlineCount(data.onlineCount);
      else if (typeof data.freeCount === 'number') setOnlineCount(data.freeCount);
    };

    const onMatch = (result: MatchResult) => {
      if (screenRef.current !== AppScreen.SEARCHING) return;
      if (result.mode === 'p2p' && !result.peer?.id) return;
      if (result.mode === 'ai_test' && !result.peer?.id) return;
      setInviteVisible(false);
      setChatInitialMessages(undefined);
      setSavedSessionId(undefined);
      setMatchedFriend(matchResultToFriend(result));
      setCurrentScreen(AppScreen.CHAT);
      setBusy();
      if (result.peer?.id) {
        clearUnread(result.peer.id).then(setUnreadMap).catch(() => {});
      }
    };

    const onInbox = (data: InboxMessagePayload) => {
      if (!data?.fromUserId || !data.roomId) return;
      const active = matchedFriendRef.current;
      // Already viewing this chat — ChatScreen handles the message
      if (
        screenRef.current === AppScreen.CHAT
        && active
        && (active.roomId === data.roomId || active.id === data.fromUserId)
      ) {
        return;
      }

      void (async () => {
        try {
          await appendInboxToHistory(data);
          const map = await incrementUnread(data.fromUserId);
          setUnreadMap(map);
          const count = map[data.fromUserId] || 1;
          if (screenRef.current === AppScreen.CHAT) {
            setInboxBanner({
              friendId: data.fromUserId,
              name: data.fromName || 'Someone',
              preview: data.preview || 'New message',
              count,
            });
          }
        } catch {
          // best-effort inbox
        }
      })();
    };

    onSocket('chat_invite', onInvite as (...args: unknown[]) => void);
    onSocket('presence_update', onPresence as (...args: unknown[]) => void);
    onSocket('match_found', onMatch as (...args: unknown[]) => void);
    onSocket('inbox_message', onInbox as (...args: unknown[]) => void);

    getUnreadMap().then(setUnreadMap).catch(() => {});

    return () => {
      offSocket('chat_invite', onInvite as (...args: unknown[]) => void);
      offSocket('presence_update', onPresence as (...args: unknown[]) => void);
      offSocket('match_found', onMatch as (...args: unknown[]) => void);
      offSocket('inbox_message', onInbox as (...args: unknown[]) => void);
    };
  }, [userProfile]);

  // Busy only while actively in chat — explore/search stay free for reconnect & matching
  useEffect(() => {
    if (!userProfile) return;
    if (currentScreen === AppScreen.CHAT) {
      setInviteVisible(false);
      setBusy();
    } else {
      setFree();
    }
  }, [currentScreen, userProfile]);

  const handleNavigate = useCallback(async (screen: AppScreen) => {
    if ([AppScreen.WELCOME, AppScreen.LOGIN, AppScreen.SIGNUP, AppScreen.QUICKSTART].includes(screen)) {
      setUserProfile(null);
      setMatchedFriend(null);
      setInviteVisible(false);
      // Remove push token while the auth token is still valid
      await unregisterPushNotifications().catch(() => {});
      await shutdownIapService().catch(() => {});
      disconnectSocket();
      await clearToken();
    }
    setCurrentScreen(screen);
  }, []);

  const enterApp = useCallback(async (profile: UserProfile) => {
    setUserProfile(profile);
    try {
      await connectSocket();
    } catch {
      // offline UI still works
    }
    setCurrentScreen(AppScreen.EXPLORE);
    getNotificationsEnabled().then((enabled) => {
      if (enabled) registerForPushNotifications().catch(() => {});
    });
    initIapService().catch(() => {});
  }, []);

  const handleLogin = useCallback(async (name: string, password: string) => {
    try {
      const profile = await loginUser(name, password);
      await enterApp(profile);
    } catch (err) {
      Alert.alert('Login failed', err instanceof Error ? err.message : 'Wrong name or password. Please try again.');
    }
  }, [enterApp]);

  const handleQuickStart = useCallback(async (name: string, gender: string) => {
    // Auto-generated password keeps the account recoverable — shown once after signup
    const alphanum = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let password = '';
    for (let i = 0; i < 10; i += 1) {
      password += alphanum[Math.floor(Math.random() * alphanum.length)];
    }
    try {
      const saved = await registerUser({
        fullName: name,
        age: 18,
        gender,
        interests: ['Music', 'Movies'],
        password,
      });
      await enterApp(saved);
      Alert.alert(
        'Welcome to TalkieNest!',
        `Your Talkie ID: ${saved.userId}\nYour password: ${password}\n\nSave these somewhere safe — you'll need them to log in on another device.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create account. Try again.';
      const title = msg.includes('Cannot reach server') ? 'Server not reachable' : 'Quick Start failed';
      Alert.alert(title, msg);
    }
  }, [enterApp]);

  const handleSignup = useCallback(async (profile: UserProfile, password: string, customUserId?: string) => {
    try {
      const saved = await registerUser({
        fullName: profile.fullName,
        age: profile.age,
        gender: profile.gender,
        interests: profile.interests,
        password,
        customUserId,
      });
      await enterApp(saved);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not create account. Try again.';
      const title = msg.includes('Cannot reach server') ? 'Server not reachable' : 'Signup failed';
      Alert.alert(title, msg);
    }
  }, [enterApp]);

  const handleMatchFound = useCallback((result: MatchResult) => {
    setInviteVisible(false);
    setChatInitialMessages(undefined);
    setSavedSessionId(undefined);
    setInboxBanner(null);
    setMatchedFriend(matchResultToFriend(result));
    setCurrentScreen(AppScreen.CHAT);
    setBusy();
    if (result.peer?.id) {
      clearUnread(result.peer.id).then(setUnreadMap).catch(() => {});
    }
  }, []);

  const handleResumeChat = useCallback(async (session: SavedChatSession) => {
    let roomId = session.roomId;
    let chatId = session.id;
    let peerOnline: boolean | undefined;
    let peerVerified: boolean | undefined;
    let peerAvatar: string | undefined;
    let peerName = session.friendName;
    let peerAge = session.friendAge;
    let peerGender = session.friendGender;
    let peerInterests = session.interests;
    let wasBlocked = false;

    if (!session.isAiChat && session.friendId) {
      const outcome = await reconnectToPeerDetailed(session.friendId);
      if (outcome.ok) {
        const reconnected = outcome.result;
        roomId = reconnected.roomId;
        chatId = reconnected.chatId;
        peerOnline = reconnected.peerOnline;
        if (reconnected.peer) {
          peerVerified = !!reconnected.peer.isVerified;
          peerAvatar = reconnected.peer.avatarUri;
          peerName = reconnected.peer.name || peerName;
          peerAge = reconnected.peer.age || peerAge;
          peerGender = reconnected.peer.gender || peerGender;
          peerInterests = reconnected.peer.interests?.length ? reconnected.peer.interests : peerInterests;
        }
      } else if (outcome.blocked) {
        wasBlocked = true;
        roomId = undefined;
      }
    }

    setInboxBanner(null);
    if (session.friendId) {
      clearUnread(session.friendId).then(setUnreadMap).catch(() => {});
    }

    setMatchedFriend({
      id: session.friendId,
      name: peerName,
      age: peerAge,
      gender: peerGender,
      interests: peerInterests,
      roomId,
      chatId,
      mode: session.isAiChat ? 'ai_test' : 'p2p',
      isVerified: peerVerified,
      avatarUri: peerAvatar,
    });
    setChatInitialMessages(session.messages);
    setSavedSessionId(session.id);
    setCurrentScreen(AppScreen.CHAT);
    setBusy();

    if (wasBlocked) {
      Alert.alert(
        'User blocked',
        'You blocked this user, so messaging is paused. Unblock to chat again.',
        [
          { text: 'Keep blocked', style: 'cancel' },
          {
            text: 'Unblock',
            onPress: () => {
              void unblockUser(session.friendId)
                .then(() => {
                  Alert.alert('Unblocked', 'You can open this chat again to continue messaging.');
                })
                .catch((e: unknown) => {
                  Alert.alert('Unblock failed', e instanceof Error ? e.message : 'Please try again.');
                });
            },
          },
        ],
      );
    } else if (!session.isAiChat && !roomId) {
      Alert.alert(
        'History loaded',
        'Your past messages are here. Live chat will connect when your friend is available.',
      );
    } else if (peerOnline === false && roomId) {
      Alert.alert(
        'Friend offline',
        'You can read your chat history. New messages will deliver when they come online.',
      );
    }
  }, []);

  const acceptInvite = () => {
    setInviteVisible(false);
    setFree();
    setCurrentScreen(AppScreen.SEARCHING);
  };

  const dismissInvite = () => setInviteVisible(false);

  const leaveChat = useCallback((_keepConnection?: boolean) => {
    setMatchedFriend(null);
    setChatInitialMessages(undefined);
    setSavedSessionId(undefined);
    setInboxBanner(null);
    setCurrentScreen(AppScreen.EXPLORE);
    setFree();
  }, []);

  const openChatsInbox = useCallback(() => {
    setMatchedFriend(null);
    setChatInitialMessages(undefined);
    setSavedSessionId(undefined);
    setInboxBanner(null);
    setExploreIntent({ tab: 'chats' });
    setCurrentScreen(AppScreen.EXPLORE);
    setFree();
  }, []);

  const openInboxFriend = useCallback(async (friendId: string) => {
    setInboxBanner(null);
    try {
      const history = await getChatHistory();
      const session = history.find((s) => s.friendId === friendId && !s.isAiChat);
      if (session) {
        await handleResumeChat(session);
        return;
      }
    } catch {
      // fall through
    }
    openChatsInbox();
  }, [handleResumeChat, openChatsInbox]);

  useEffect(() => {
    const onBackPress = () => {
      if (inviteVisible) {
        setInviteVisible(false);
        return true;
      }

      switch (screenRef.current) {
        case AppScreen.SEARCHING:
          setCurrentScreen(AppScreen.EXPLORE);
          setFree();
          return true;
        case AppScreen.LOGIN:
        case AppScreen.SIGNUP:
        case AppScreen.QUICKSTART:
          setCurrentScreen(AppScreen.WELCOME);
          return true;
        default:
          return false;
      }
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [inviteVisible, leaveChat]);

  const isDarkScreen = currentScreen === AppScreen.CHAT;

  return (
    <SafeAreaProvider>
      <StatusBar style={isDarkScreen ? 'light' : 'dark'} />
      <SafeAreaView
        style={{ flex: 1, backgroundColor: isDarkScreen ? colors.chatBg : colors.white }}
        edges={isDarkScreen ? ['top', 'left', 'right'] : undefined}
      >
        {currentScreen === AppScreen.WELCOME && (
          <WelcomeScreen onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.LOGIN && (
          <LoginScreen onLogin={handleLogin} onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.SIGNUP && (
          <SignupScreen onSignup={handleSignup} onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.QUICKSTART && (
          <QuickStartScreen onQuickStart={handleQuickStart} onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.EXPLORE && userProfile && (
          <ExploreScreen
            userProfile={userProfile}
            onlineCount={onlineCount}
            unreadMap={unreadMap}
            onStartSearching={() => {
              setFree();
              setCurrentScreen(AppScreen.SEARCHING);
            }}
            onNavigate={handleNavigate}
            onResumeChat={handleResumeChat}
            onProfileUpdate={setUserProfile}
            intent={exploreIntent}
            onIntentConsumed={() => setExploreIntent(null)}
          />
        )}
        {currentScreen === AppScreen.SEARCHING && (
          <SearchingScreen
            onCancel={() => {
              setCurrentScreen(AppScreen.EXPLORE);
              setFree();
            }}
            onMatched={handleMatchFound}
            interests={userProfile?.interests}
            onlineCount={onlineCount}
          />
        )}
        {currentScreen === AppScreen.CHAT && userProfile && matchedFriend && (
          <Suspense fallback={
            <View style={styles.chatLoading}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.chatLoadingText}>Loading chat...</Text>
            </View>
          }>
            <ChatScreen
              userProfile={userProfile}
              matchedFriend={matchedFriend}
              initialMessages={chatInitialMessages}
              savedSessionId={savedSessionId}
              otherUnreadCount={totalUnread(
                Object.fromEntries(
                  Object.entries(unreadMap).filter(([id]) => id !== matchedFriend.id),
                ),
              )}
              onPressUnread={openChatsInbox}
              inboxBanner={inboxBanner}
              onOpenInboxFriend={openInboxFriend}
              onDismissInboxBanner={() => setInboxBanner(null)}
              onExit={leaveChat}
              onSkip={() => {
                setFree();
                setMatchedFriend(null);
                setChatInitialMessages(undefined);
                setSavedSessionId(undefined);
                setInboxBanner(null);
                setCurrentScreen(AppScreen.SEARCHING);
              }}
            />
          </Suspense>
        )}

        {/* Chat invite — only while free on Explore */}
        <Modal visible={inviteVisible} transparent animationType="fade">
          <View style={inviteStyles.overlay}>
            <View style={inviteStyles.card}>
              <View style={inviteStyles.iconWrap}>
                <MessageCircle size={28} color={colors.primary} />
              </View>
              <Text style={inviteStyles.title}>Chat invite</Text>
              <Text style={inviteStyles.sub}>{inviteMessage}</Text>
              <GradientButton label="Connect now" onPress={acceptInvite} style={{ width: '100%' }} />
              <TouchableOpacity onPress={dismissInvite} style={inviteStyles.later}>
                <Text style={inviteStyles.laterText}>Later</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  chatLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.chatBg,
    gap: spacing.md,
  },
  chatLoadingText: { color: colors.textGray, fontSize: 14, fontWeight: '600' },
});

const inviteStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.rose50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '800', color: colors.textDark },
  sub: { fontSize: 14, color: colors.textGray, textAlign: 'center', lineHeight: 20 },
  later: { paddingVertical: spacing.sm },
  laterText: { color: colors.textGray, fontWeight: '600', fontSize: 14 },
});
