import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  SafeAreaProvider, SafeAreaView,
} from 'react-native-safe-area-context';
import {
  Modal,
  View,
  StyleSheet,
  TouchableOpacity,
  BackHandler,
  AppState,
} from 'react-native';
import { Text } from './components/ui/AppText';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import * as SplashScreen from 'expo-splash-screen';
import { MessageCircle } from 'lucide-react-native';
import { AppScreen, UserProfile, MatchedFriend, SavedChatSession, ExploreIntent } from './types';
import ForgotPasswordScreen from './components/ForgotPasswordScreen';
import { getInviteInfo, sendInviteCode, type InviteInfo } from './services/invitesApi';
import { strings } from './i18n/strings';
import { forgetInviteCode, watchInviteCode } from './services/inviteLinkService';
import { WelcomeScreen, LoginScreen, SignupScreen, QuickStartScreen, clearSignupDraft } from './components/AuthScreens';
import ExploreScreen from './components/ExploreScreen';
import SearchingScreen from './components/SearchingScreen';
// Static import — lazy() caused LoadBundleFromServerError on Android Dev Client
// when opening saved chats (separate Metro chunk request timed out / reverse dropped).
import ChatScreen from './components/ChatScreen';
import MatchCelebration from './components/ui/MatchCelebration';
import { themedStyles, type AppColorPalette, spacing, radius, fontSizes } from './theme';
import type { ChatTheme } from './theme/chatThemes';
import { ThemeProvider, useAppTheme } from './context/ThemeContext';
import { fetchIsOnline, NetworkProvider, subscribeNetwork } from './context/NetworkContext';
import OfflineBanner from './components/OfflineBanner';
import { resolveApiBaseUrl } from './config';
import { toUserMessage } from './utils/userFacingError';
import { loginUser, registerUser, fetchMe } from './services/authApi';
import { offerToSaveLogin } from './services/savedLogin';
import {
  connectSocket, disconnectSocket, getSocket, isSocketConnected, onSocket, offSocket, markMessagesDelivered, setFree,
} from './services/socketService';
import { matchResultToFriend, reconnectToPeerDetailed, sendChatRequest } from './services/matchApi';
import { unblockUser } from './services/socketService';
import { clearToken, getToken, setSessionEndedHandler } from './services/apiClient';
import {
  registerForPushNotifications, unregisterPushNotifications, getNotificationsEnabled,
  setupNotificationListeners, consumeInitialNotificationTap, watchPushTokenRefresh,
  presentLocalNotification, dismissChatNotifications,
  PushNotificationPayload,
} from './services/notificationService';
import { MatchResult } from './services/matchApi';
import GradientButton from './components/ui/GradientButton';
import AppLoadingScreen from './components/ui/AppLoadingScreen';
import ForceUpdateScreen from './components/ForceUpdateScreen';
import CredentialsSaveModal from './components/CredentialsSaveModal';
import { initIapService, shutdownIapService } from './services/iapService';
import { initAdMob } from './services/admobService';
import {
  UnreadMap, getUnreadMap, incrementUnread, clearUnread, syncUnread, totalUnread,
  addKeptChats, appendInboxToHistory, InboxMessagePayload, KeptChat,
} from './services/unreadService';
import { forgetMessages, getChatHistory, getChatSessionByFriendId, sessionIdForFriend } from './services/chatHistoryService';
import { recordRefused, recordSent, sendWaitingMessages } from './services/outbox';
import { forgetUser, getOfflineUser, rememberUser } from './services/profileStorage';
import { checkCachedForceUpdate, checkForceUpdate, ForceUpdateInfo } from './services/appVersionApi';
import { showAppDialog } from './services/dialogService';
import { bootMark } from './utils/bootMark';
import { installCrashGuard } from './services/crashGuard';
import { getRandomBytes } from 'expo-crypto';
import { generateQuickStartPassword } from './utils/quickStartPassword';
import AppDialogHost from './components/ui/AppDialogHost';
import {
  savePendingCredentials,
  loadPendingCredentials,
  clearPendingCredentials,
} from './services/credentialsSaveStorage';

const AUTH_SCREENS = [
  AppScreen.WELCOME, AppScreen.LOGIN, AppScreen.FORGOT_PASSWORD, AppScreen.SIGNUP, AppScreen.QUICKSTART,
];

/** The icons at the top and the buttons at the bottom, readable on what the app draws behind them. */
function SystemBars({ light }: { light: boolean }) {
  const style = light ? 'light' : 'dark';
  return (
    <>
      <StatusBar style={style} />
      <NavigationBar style={style} />
    </>
  );
}

export default function TalkieNestApp() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <NetworkProvider>
          <TalkieNestAppInner />
          {/* Branded replacement for Alert.alert — mounted last so it sits above screens. */}
          <AppDialogHost />
        </NetworkProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function TalkieNestAppInner() {
  const { colors, isDark } = useAppTheme();
  const inviteStyles = createInviteStyles(colors);
  const [bootReady, setBootReady] = useState(false);
  const [forceUpdate, setForceUpdate] = useState<ForceUpdateInfo | null>(null);
  const [credentialsSave, setCredentialsSave] = useState<{
    talkieId: string;
    password: string;
    displayName: string;
    profile: UserProfile;
  } | null>(null);
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(AppScreen.WELCOME);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const authInFlightRef = useRef(false);
  const [matchedFriend, setMatchedFriend] = useState<MatchedFriend | null>(null);
  const [chatTheme, setChatTheme] = useState<ChatTheme | null>(null);
  const [chatInitialMessages, setChatInitialMessages] = useState<import('./types').ChatMessage[] | undefined>();
  const [savedSessionId, setSavedSessionId] = useState<string | undefined>();
  const [chatSessionLocked, setChatSessionLocked] = useState(false);
  const [inviteVisible, setInviteVisible] = useState(false);
  /** Peer name while the short match celebration plays (report P2-15). */
  const [celebrateName, setCelebrateName] = useState<string | null>(null);
  // Leaving the chat early cancels a pending celebration so it never replays on a resumed chat.
  useEffect(() => {
    if (currentScreen !== AppScreen.CHAT) setCelebrateName(null);
  }, [currentScreen]);
  const [inviteMessage, setInviteMessage] = useState('');
  /** The code of a friend's invite link. */
  const [linkedInvite, setLinkedInvite] = useState<string>();
  const [onlineCount, setOnlineCount] = useState(0);
  const [exploreIntent, setExploreIntent] = useState<ExploreIntent | null>(null);
  const [unreadMap, setUnreadMap] = useState<UnreadMap>({});
  /** Goes up when a saved chat changed while the list may be showing. */
  const [chatsVersion, setChatsVersion] = useState(0);
  const [inboxBanner, setInboxBanner] = useState<{
    friendId: string;
    name: string;
    preview: string;
    count: number;
  } | null>(null);
  const pendingNotificationRef = useRef<PushNotificationPayload | null>(null);
  const openPeerChatRef = useRef<(peerId: string) => Promise<void>>(async () => {});
  const openInboxFriendRef = useRef<(friendId: string) => void>(() => {});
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
        setInviteMessage(data.message || 'Someone is looking for a chat right now');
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
      case 'referral_reward':
        setExploreIntent({ openInvites: true });
        setCurrentScreen(AppScreen.EXPLORE);
        break;
      case 'chat_request':
        setExploreIntent({ tab: 'chats' });
        setCurrentScreen(AppScreen.EXPLORE);
        break;
      case 'new_message':
      case 'inbox_message': {
        const friendId = typeof data.fromUserId === 'string' ? data.fromUserId : '';
        if (friendId) {
          openInboxFriendRef.current(friendId);
        } else {
          setExploreIntent({ tab: 'chats' });
          setCurrentScreen(AppScreen.EXPLORE);
        }
        break;
      }
      default:
        break;
    }
  }, [userProfile]);

  const markChatOpened = useCallback((friendId: string) => {
    clearUnread(friendId).then(setUnreadMap).catch(() => {});
    void dismissChatNotifications(friendId).catch(() => {});
  }, []);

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
    return () => {
      disconnectSocket();
      void shutdownIapService();
    };
  }, []);

  useEffect(() => {
    if (!bootReady) return undefined;
    bootMark('first screen ready');
    installCrashGuard();
    // The shop and ads load a lot of code. On a phone with little memory they held up the first screen.
    const timer = setTimeout(() => {
      initIapService().catch(() => {});
      void initAdMob();
    }, 5000);
    return () => clearTimeout(timer);
  }, [bootReady]);

  // Re-check force update whenever app returns to foreground (admin can flip it live)
  useEffect(() => {
    const run = () => {
      checkForceUpdate()
        .then((update) => {
          if (update?.required) setForceUpdate(update);
        })
        .catch(() => {});
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => watchInviteCode(setLinkedInvite), []);

  const dropLinkedInvite = useCallback(() => {
    setLinkedInvite(undefined);
    void forgetInviteCode();
  }, []);

  // An invite link opened with an account: a new account can still use it.
  const enteredAs = currentScreen === AppScreen.EXPLORE ? userProfile?.id : undefined;
  useEffect(() => {
    if (!linkedInvite || !enteredAs) return;
    let left = false;
    const offer = (info: InviteInfo) => {
      if (left) return;
      left = true;
      dropLinkedInvite();
      if (!info.canUseCode || info.code === linkedInvite) return;
      showAppDialog(strings.invite.useTitle, strings.invite.useMessage(linkedInvite), [
        { text: strings.invite.later, style: 'cancel' },
        {
          text: strings.invite.useCode,
          onPress: () => {
            sendInviteCode(linkedInvite)
              .then((next) => showAppDialog(strings.invite.title, next.usedCode === 'rewarded'
                ? strings.invite.codePaid(next.rewards.friend)
                : next.usedCode === 'not_counted'
                  ? strings.invite.codeNotCounted
                  : strings.invite.codeAccepted(next.rewards.friend), undefined, 'success'))
              .catch((e: unknown) => showAppDialog(strings.invite.title, toUserMessage(e, strings.invite.loadFailed), undefined, 'error'));
          },
        },
      ]);
    };
    const ask = () => { getInviteInfo().then(offer).catch(() => {}); };
    ask();
    // With a slow start the first try has no server yet.
    onSocket('connect', ask);
    return () => { left = true; offSocket('connect', ask); };
  }, [linkedInvite, enteredAs, dropLinkedInvite]);

  // Restore session from saved JWT on app launch — keep branded boot until done
  useEffect(() => {
    let cancelled = false;
    const startedAt = Date.now();
    bootMark('app drawn');

    (async () => {
      try {
        // Without a server, open after a few seconds with what the phone remembers.
        const found = await Promise.race([
          resolveApiBaseUrl().then(() => true, () => false),
          new Promise<boolean>((r) => setTimeout(() => r(false), 5000)),
        ]);

        bootMark(found ? 'server found' : 'no server yet');

        // Force update check first — block entire app if below min version
        const update = await (found ? checkForceUpdate() : checkCachedForceUpdate()).catch(() => null);
        if (cancelled) return;
        if (update?.required) {
          setForceUpdate(update);
          setBootReady(true);
          await SplashScreen.hideAsync().catch(() => {});
          return;
        }

        const pending = await loadPendingCredentials().catch(() => null);
        if (cancelled) return;

        // Without internet, open with what the phone remembers instead of asking to log in again.
        const signedIn = !!await getToken();
        const profile = found
          ? await fetchMe().catch(getOfflineUser)
          : signedIn ? await getOfflineUser() : null;
        if (cancelled) return;
        if (!found) {
          checkForceUpdate().then((late) => { if (!cancelled && late?.required) setForceUpdate(late); }).catch(() => {});
          fetchMe().then((fresh) => {
            if (!cancelled && fresh) setUserProfile((now) => (now?.id === fresh.id ? fresh : now));
          }).catch(() => {});
        }

        // Re-show credentials modal after process death until user confirms save
        if (pending) {
          setCredentialsSave({
            talkieId: pending.talkieId,
            password: pending.password,
            displayName: pending.displayName,
            profile: profile ?? {
              fullName: pending.displayName,
              userId: pending.talkieId,
              age: 18,
              gender: 'Other',
              interests: ['Music', 'Movies'],
            },
          });
          // Do not enter EXPLORE until credentials are acknowledged
        } else if (profile) {
          setUserProfile(profile);
          connectSocket().catch(() => {});
          setCurrentScreen(AppScreen.EXPLORE);
          getNotificationsEnabled().then((enabled) => {
            if (enabled) registerForPushNotifications().catch(() => {});
          });
        }
      } catch {
        // no saved session or server unreachable — show Welcome
      } finally {
        const elapsed = Date.now() - startedAt;
        const minMs = 550;
        if (elapsed < minMs) {
          await new Promise((r) => setTimeout(r, minMs - elapsed));
        }
        if (cancelled) return;
        setBootReady(true);
        await SplashScreen.hideAsync().catch(() => {});
      }
    })();

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (userProfile) rememberUser(userProfile).catch(() => {});
  }, [userProfile]);

  // Connect when the internet comes back or the app is opened again
  const loggedIn = !!userProfile;
  useEffect(() => {
    if (!loggedIn) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let left = false;
    const reconnect = () => {
      clearTimeout(retry);
      connectSocket().catch(() => {
        // A socket retries by itself. Without one, no server was found yet: look again.
        if (!left && !getSocket()) retry = setTimeout(reconnect, 10_000);
      });
    };
    if (!getSocket()) reconnect();
    const stopNetwork = subscribeNetwork((online) => { if (online) reconnect(); });
    const appState = AppState.addEventListener('change', (state) => { if (state === 'active') reconnect(); });
    return () => {
      left = true;
      clearTimeout(retry);
      stopNetwork();
      appState.remove();
    };
  }, [loggedIn]);

  // Presence + chat invites (only when free on Explore)
  useEffect(() => {
    if (!userProfile) return;

    const onInvite = (data: { message?: string }) => {
      const screen = screenRef.current;
      // No invites while in chat or already searching
      if (screen === AppScreen.CHAT || screen === AppScreen.SEARCHING) return;
      if (screen !== AppScreen.EXPLORE) return;
      const msg = data.message || 'Someone is looking for a chat right now';
      setInviteMessage(msg);
      setInviteVisible(true);
      void presentLocalNotification({
        title: 'TalkieNest',
        body: msg,
        data: { type: 'chat_invite', message: msg },
        channelId: 'chat_invite',
        throttleKey: 'chat_invite',
        throttleMs: 15_000,
      });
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
      setChatSessionLocked(false);
      const friend = matchResultToFriend(result);
      setMatchedFriend(friend);
      setCelebrateName(friend.name);
      setCurrentScreen(AppScreen.CHAT);
      // Stay free — user can keep other chats and Nest-match again later
      setFree();
      if (result.peer?.id) {
        markChatOpened(result.peer.id);
      }
    };

    const onRequestAccepted = (data: { peerId?: string; name?: string }) => {
      const peerId = data?.peerId;
      if (!peerId || screenRef.current !== AppScreen.EXPLORE) return;
      showAppDialog('Chat request accepted', `${data.name || 'Your friend'} accepted your chat request.`, [
        { text: 'Later', style: 'cancel' },
        { text: 'Open chat', onPress: () => { void openPeerChatRef.current(peerId); } },
      ]);
    };

    const alertMessage = (data: InboxMessagePayload) => {
      const preview = data.preview || 'New message';
      void presentLocalNotification({
        title: data.fromName || 'Someone',
        body: preview,
        data: {
          type: 'new_message',
          fromUserId: data.fromUserId,
          roomId: data.roomId,
          chatId: data.chatId,
          message: preview,
        },
        channelId: 'messages',
        throttleKey: `msg:${data.fromUserId}`,
        throttleMs: 2000,
      }).catch(() => {});
    };

    const onInbox = (data: InboxMessagePayload) => {
      if (!data?.fromUserId || !data.roomId) return;
      if (data.message?.id) markMessagesDelivered(data.roomId, [data.message.id]);
      const active = matchedFriendRef.current;
      // Already viewing this chat — ChatScreen handles the message
      if (
        screenRef.current === AppScreen.CHAT
        && active
        && (active.roomId === data.roomId || active.id === data.fromUserId)
      ) {
        // The chat is open, but the phone shows another app or is locked.
        if (AppState.currentState !== 'active') alertMessage(data);
        return;
      }
      if (data.isLocked === false) return;

      void (async () => {
        try {
          await appendInboxToHistory(data);
          const map = await incrementUnread(data.fromUserId);
          setUnreadMap(map);
          const count = map[data.fromUserId] || 1;
          const preview = data.preview || 'New message';
          const name = data.fromName || 'Someone';
          if (screenRef.current === AppScreen.CHAT) {
            setInboxBanner({
              friendId: data.fromUserId,
              name,
              preview,
              count,
            });
          }
          // Sidebar notifications ON → show SMS alert even when app is open on another screen
          alertMessage(data);
        } catch {
          // best-effort inbox
        }
      })();
    };

    // Texts written without internet, in chats that are not open. An open chat sends its own.
    const onConnect = () => {
      const openRoom = screenRef.current === AppScreen.CHAT ? matchedFriendRef.current?.roomId : undefined;
      void sendWaitingMessages(openRoom).catch(() => {});
    };
    const refreshChatList = () => setChatsVersion((v) => v + 1);
    const onAck = (ack: Parameters<typeof recordSent>[0]) => {
      void recordSent(ack).then(refreshChatList).catch(() => {});
    };
    const onRefused = (data: { clientTempId?: string }) => {
      if (data?.clientTempId) void recordRefused(data.clientTempId).then(refreshChatList).catch(() => {});
    };

    const onKept = (chats: KeptChat[]) => {
      if (!Array.isArray(chats)) return;
      const openId = screenRef.current === AppScreen.CHAT ? matchedFriendRef.current?.id : undefined;
      void (async () => {
        if (await addKeptChats(chats)) refreshChatList();
        setUnreadMap(await syncUnread(chats, openId));
      })().catch(() => {});
    };
    const onDeleted = (data: { messageId?: string; scope?: string }) => {
      if (data?.messageId && data.scope === 'everyone') {
        void forgetMessages([data.messageId]).then(refreshChatList).catch(() => {});
      }
    };
    onSocket('message_deleted', onDeleted as (...args: unknown[]) => void);
    onSocket('kept_chats', onKept as (...args: unknown[]) => void);
    onSocket('connect', onConnect);
    if (isSocketConnected()) onConnect();
    onSocket('message_ack', onAck as (...args: unknown[]) => void);
    onSocket('error_message', onRefused as (...args: unknown[]) => void);
    onSocket('chat_invite', onInvite as (...args: unknown[]) => void);
    onSocket('presence_update', onPresence as (...args: unknown[]) => void);
    onSocket('match_found', onMatch as (...args: unknown[]) => void);
    onSocket('chat_request_accepted', onRequestAccepted as (...args: unknown[]) => void);
    onSocket('inbox_message', onInbox as (...args: unknown[]) => void);

    getUnreadMap().then(setUnreadMap).catch(() => {});

    return () => {
      offSocket('message_deleted', onDeleted as (...args: unknown[]) => void);
      offSocket('kept_chats', onKept as (...args: unknown[]) => void);
      offSocket('connect', onConnect);
      offSocket('message_ack', onAck as (...args: unknown[]) => void);
      offSocket('error_message', onRefused as (...args: unknown[]) => void);
      offSocket('chat_invite', onInvite as (...args: unknown[]) => void);
      offSocket('presence_update', onPresence as (...args: unknown[]) => void);
      offSocket('match_found', onMatch as (...args: unknown[]) => void);
      offSocket('chat_request_accepted', onRequestAccepted as (...args: unknown[]) => void);
      offSocket('inbox_message', onInbox as (...args: unknown[]) => void);
    };
  }, [userProfile]);

  // Multi-chat: never mark busy just for opening a chat. Hide invites while in chat/search.
  useEffect(() => {
    if (!userProfile) return;
    if (currentScreen === AppScreen.CHAT) {
      setInviteVisible(false);
    }
  }, [currentScreen, userProfile]);

  const handleNavigate = useCallback(async (screen: AppScreen) => {
    // Ignore auth teardown while Quick Start / signup registration is in flight
    if (authInFlightRef.current) return;
    if (AUTH_SCREENS.includes(screen)) {
      setUserProfile(null);
      setMatchedFriend(null);
      setInviteVisible(false);
      // Show the next screen now: the network calls below left an empty screen for seconds.
      setCurrentScreen(screen);
      disconnectSocket();
      void shutdownIapService().catch(() => {});
      const token = await getToken();
      await clearToken();
      await forgetUser().catch(() => {});
      if (token) void unregisterPushNotifications(token).catch(() => {});
      return;
    }
    setCurrentScreen(screen);
  }, []);

  // The server stopped accepting this login: the password was changed, or the account is gone.
  useEffect(() => {
    let leaving = false;
    const leave = () => {
      if (leaving || AUTH_SCREENS.includes(screenRef.current)) return;
      leaving = true;
      setMatchedFriend(null);
      setUserProfile(null);
      setInviteVisible(false);
      disconnectSocket();
      void shutdownIapService().catch(() => {});
      void clearToken().finally(() => { leaving = false; });
      void forgetUser().catch(() => {});
      setCurrentScreen(AppScreen.LOGIN);
      showAppDialog('Signed out', 'Your session has ended. Please sign in again.');
    };
    setSessionEndedHandler(leave);
    onSocket('session_ended', leave);
    return () => {
      setSessionEndedHandler(() => {});
      offSocket('session_ended', leave);
    };
  }, []);

  const enterApp = useCallback(async (profile: UserProfile) => {
    // Before any screen reads the chats that are saved on the phone
    await rememberUser(profile).catch(() => {});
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
    const profile = await loginUser(name, password);
    await enterApp(profile);
    void offerToSaveLogin(profile.userId || '', password, false);
  }, [enterApp]);

  const handleQuickStart = useCallback(async (name: string, gender: string) => {
    // Auto-generated password — must be copied/saved in CredentialsSaveModal before entering app
    const password = generateQuickStartPassword(getRandomBytes);
    authInFlightRef.current = true;
    try {
      const saved = await registerUser({
        fullName: name,
        age: 18,
        gender,
        interests: ['Music', 'Movies'],
        password,
      });
      // A code that no longer exists must not stop them from joining.
      if (linkedInvite) await sendInviteCode(linkedInvite).catch(() => {});
      dropLinkedInvite();
      clearSignupDraft();
      const talkieId = saved.userId || '';
      const displayName = saved.fullName || name;
      const payload = { talkieId, password, displayName, profile: saved };
      await savePendingCredentials({ talkieId, password, displayName }).catch(() => {});
      setCredentialsSave(payload);
    } catch (err) {
      showAppDialog('Quick Start failed', toUserMessage(err, 'Could not create account. Try again.'), undefined, 'error');
    } finally {
      authInFlightRef.current = false;
    }
  }, [linkedInvite, dropLinkedInvite]);

  const finishCredentialsSave = useCallback(async () => {
    if (!credentialsSave) return;
    const { profile, talkieId, password } = credentialsSave;
    setCredentialsSave(null);
    await clearPendingCredentials().catch(() => {});
    void offerToSaveLogin(talkieId, password, true);
    // Prefer live session; otherwise log in again with the new account
    try {
      const me = await fetchMe();
      if (me) {
        await enterApp(me);
        return;
      }
    } catch {
      // fall through
    }
    try {
      const loggedIn = await loginUser(talkieId, password);
      await enterApp(loggedIn);
    } catch {
      await enterApp(profile);
    }
  }, [credentialsSave, enterApp]);

  const handleSignup = useCallback(async (profile: UserProfile, password: string, customUserId?: string, inviteCode?: string) => {
    authInFlightRef.current = true;
    try {
      const saved = await registerUser({
        fullName: profile.fullName,
        age: profile.age,
        gender: profile.gender,
        interests: profile.interests,
        password,
        customUserId,
        inviteCode,
      });
      dropLinkedInvite();
      clearSignupDraft();
      const talkieId = saved.userId || '';
      const displayName = saved.fullName || profile.fullName;
      // Auto-assigned ID: require save modal. Custom ID: brief dialog then enter.
      if (!customUserId) {
        await savePendingCredentials({ talkieId, password, displayName }).catch(() => {});
        setCredentialsSave({ talkieId, password, displayName, profile: saved });
      } else {
        // Enter first: closing the dialog any way must not leave them on the sign-up form.
        await enterApp(saved);
        await offerToSaveLogin(talkieId, password, true);
        showAppDialog(
          'Account created',
          `Your Talkie ID is @${talkieId}.\n\nNext time, log in with this Talkie ID and your password. Verify your phone in Profile, so you can also log in with your number.`,
          [{ text: 'Continue' }],
          'success',
        );
      }
    } catch (err) {
      const message = toUserMessage(err, 'Could not create account. Try again.');
      if (/already taken/i.test(message)) {
        showAppDialog(
          'Talkie ID already taken',
          'Choose another Talkie ID. If this account is yours, log in instead.',
          [
            { text: 'Change ID', style: 'cancel' },
            { text: 'Log in', onPress: () => setCurrentScreen(AppScreen.LOGIN) },
          ],
          'error',
        );
        return;
      }
      showAppDialog('Signup failed', message, undefined, 'error');
    } finally {
      authInFlightRef.current = false;
    }
  }, [enterApp, dropLinkedInvite]);

  const sayAccountGone = useCallback((name?: string) => {
    showAppDialog('Account deleted', `${name || 'This person'} no longer has an account. You can still read your old messages.`);
  }, []);

  const handleMatchFound = useCallback((result: MatchResult) => {
    setInviteVisible(false);
    setChatInitialMessages(undefined);
    setSavedSessionId(undefined);
    setChatSessionLocked(false);
    setInboxBanner(null);
    const friend = matchResultToFriend(result);
    setMatchedFriend(friend);
    setCelebrateName(friend.name);
    setCurrentScreen(AppScreen.CHAT);
    setFree();
    if (result.peer?.id) {
      markChatOpened(result.peer.id);
    }
  }, []);

  const askToSendRequest = useCallback((peerId: string) => {
    const send = async () => {
      try {
        if (await sendChatRequest(peerId) === 'open') {
          await openPeerChatRef.current(peerId);
          return;
        }
        showAppDialog('Request sent', 'You can chat as soon as they accept your request.', undefined, 'success');
      } catch (e: unknown) {
        showAppDialog('Request not sent', toUserMessage(e, 'Please try again.'), undefined, 'error');
      }
    };
    showAppDialog('Send a chat request?', 'They will see your profile and can accept or decline.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send request', onPress: () => { void send(); } },
    ]);
  }, []);

  const handleOpenPeerChat = useCallback(async (peerId: string) => {
    try {
      await connectSocket().catch(() => {});
      const local = await getChatSessionByFriendId(peerId);
      const outcome = await reconnectToPeerDetailed(peerId);
      if (!outcome.ok) {
        // Still allow opening local history offline
        if (local?.messages?.length) {
          setInboxBanner(null);
          markChatOpened(peerId);
          setMatchedFriend({
            id: peerId,
            name: local.friendName,
            age: local.friendAge,
            gender: local.friendGender,
            interests: local.interests,
            roomId: outcome.gone || outcome.needsRequest || outcome.blocked ? undefined : local.roomId,
            chatId: local.id,
            mode: 'p2p',
          });
          setChatInitialMessages(local.messages);
          setSavedSessionId(local.id);
          setChatSessionLocked(!!local.isLocked);
          setCurrentScreen(AppScreen.CHAT);
          if (outcome.gone) sayAccountGone(local.friendName);
          else if (outcome.needsRequest) askToSendRequest(peerId);
          return;
        }
        if (outcome.needsRequest) {
          askToSendRequest(peerId);
          return;
        }
        showAppDialog(
          outcome.blocked ? 'Blocked' : outcome.gone ? 'Account deleted' : 'Could not open chat',
          outcome.blocked
            ? 'Messaging is blocked with this user.'
            : outcome.gone ? 'This person no longer has an account.' : 'User not available right now. Try again.',
          undefined,
          'error',
        );
        return;
      }
      const r = outcome.result;
      setInboxBanner(null);
      markChatOpened(peerId);
      setMatchedFriend({
        id: r.peer.id,
        name: r.peer.name || local?.friendName || 'Friend',
        age: r.peer.age || local?.friendAge || 18,
        gender: r.peer.gender || local?.friendGender || 'Non-binary',
        interests: r.peer.interests?.length ? r.peer.interests : (local?.interests || []),
        roomId: r.roomId,
        chatId: r.chatId,
        mode: 'p2p',
        isVerified: !!r.peer.isVerified,
        avatarUri: r.peer.avatarUri,
        displayId: r.peer.displayId,
      });
      // Keep previous SMS — never open empty and overwrite history
      setChatInitialMessages(local?.messages?.length ? local.messages : undefined);
      setSavedSessionId(local?.id || sessionIdForFriend(peerId));
      setChatSessionLocked(!!local?.isLocked);
      setCurrentScreen(AppScreen.CHAT);
      setFree();
    } catch (err) {
      showAppDialog('Could not open chat', toUserMessage(err, 'Please try again.'), undefined, 'error');
    }
  }, []);

  openPeerChatRef.current = handleOpenPeerChat;

  const handleResumeChat = useCallback(async (session: SavedChatSession) => {
    let roomId = session.roomId;
    let chatId = session.id;
    let peerOnline: boolean | undefined;
    let peerVerified: boolean | undefined;
    let peerAvatar: string | undefined;
    let peerTalkieId: string | undefined;
    let peerName = session.friendName;
    let peerAge = session.friendAge;
    let peerGender = session.friendGender;
    let peerInterests = session.interests;
    let wasBlocked = false;
    let isGone = false;
    let needsRequest = false;

    if (!session.isAiChat && session.friendId) {
      // Without internet the saved chat opens at once; its room is joined after reconnecting.
      const outcome = await fetchIsOnline()
        ? await reconnectToPeerDetailed(session.friendId)
        : { ok: false as const, blocked: false };
      if (outcome.ok) {
        const reconnected = outcome.result;
        roomId = reconnected.roomId;
        chatId = reconnected.chatId;
        peerOnline = reconnected.peerOnline;
        if (reconnected.peer) {
          peerVerified = !!reconnected.peer.isVerified;
          peerAvatar = reconnected.peer.avatarUri;
          peerTalkieId = reconnected.peer.displayId;
          peerName = reconnected.peer.name || peerName;
          peerAge = reconnected.peer.age || peerAge;
          peerGender = reconnected.peer.gender || peerGender;
          peerInterests = reconnected.peer.interests?.length ? reconnected.peer.interests : peerInterests;
        }
      } else if (outcome.blocked) {
        wasBlocked = true;
        roomId = undefined;
      } else if (outcome.gone || outcome.needsRequest) {
        isGone = !!outcome.gone;
        needsRequest = !isGone;
        roomId = undefined;
      }
    }

    setInboxBanner(null);
    if (session.friendId) {
      markChatOpened(session.friendId);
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
      displayId: peerTalkieId,
    });
    setChatInitialMessages(session.messages);
    setSavedSessionId(session.id);
    setChatSessionLocked(!!session.isLocked);
    setCurrentScreen(AppScreen.CHAT);
    setFree();

    if (wasBlocked) {
      showAppDialog(
        'User blocked',
        'You blocked this user, so messaging is paused. Unblock to chat again.',
        [
          { text: 'Keep blocked', style: 'cancel' },
          {
            text: 'Unblock',
            onPress: () => {
              void unblockUser(session.friendId)
                .then(() => {
                  showAppDialog('Unblocked', 'You can open this chat again to continue messaging.', undefined, 'success');
                })
                .catch((e: unknown) => {
                  showAppDialog('Unblock failed', toUserMessage(e, 'Please try again.'), undefined, 'error');
                });
            },
          },
        ],
      );
    } else if (isGone) {
      sayAccountGone(peerName);
    } else if (needsRequest) {
      askToSendRequest(session.friendId);
    } else if (!session.isAiChat && !roomId) {
      showAppDialog(
        'History loaded',
        'Your past messages are here. Live chat will connect when your friend is available.',
      );
    } else if (peerOnline === false && roomId) {
      showAppDialog(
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

  /** Leave open chat UI only — history/rooms stay. Go to Chats tab for multi-chat switch. */
  const leaveChat = useCallback((_keepConnection?: boolean) => {
    setMatchedFriend(null);
    setChatInitialMessages(undefined);
    setSavedSessionId(undefined);
    setChatSessionLocked(false);
    setInboxBanner(null);
    setExploreIntent({ tab: 'chats' });
    setCurrentScreen(AppScreen.EXPLORE);
    setFree();
  }, []);

  const leaveChatToCoins = useCallback(() => {
    setMatchedFriend(null);
    setChatInitialMessages(undefined);
    setSavedSessionId(undefined);
    setChatSessionLocked(false);
    setInboxBanner(null);
    setExploreIntent({ openCoins: true });
    setCurrentScreen(AppScreen.EXPLORE);
    setFree();
  }, []);

  const openChatsInbox = useCallback(() => {
    leaveChat();
  }, [leaveChat]);

  const openInboxFriend = useCallback(async (friendId: string) => {
    setInboxBanner(null);
    // A notification of the chat that is open already. A timed chat cannot be opened a second time.
    if (screenRef.current === AppScreen.CHAT && matchedFriendRef.current?.id === friendId) return;
    try {
      const history = await getChatHistory();
      const session = history.find((s) => s.friendId === friendId && !s.isAiChat);
      if (session) {
        await handleResumeChat(session);
        return;
      }
      // First chat with this person, e.g. they just accepted a request.
      await handleOpenPeerChat(friendId);
      return;
    } catch {
      // fall through
    }
    openChatsInbox();
  }, [handleResumeChat, handleOpenPeerChat, openChatsInbox]);
  openInboxFriendRef.current = (friendId: string) => { void openInboxFriend(friendId); };

  useEffect(() => {
    const onBackPress = () => {
      if (credentialsSave) {
        // Must save credentials before leaving Quick Start
        return true;
      }
      if (authInFlightRef.current) {
        // Don't tear down while Quick Start / signup is registering
        return true;
      }
      if (inviteVisible) {
        setInviteVisible(false);
        return true;
      }

      switch (screenRef.current) {
        case AppScreen.CHAT:
          leaveChat();
          return true;
        case AppScreen.SEARCHING:
          setCurrentScreen(AppScreen.EXPLORE);
          setFree();
          return true;
        case AppScreen.FORGOT_PASSWORD:
          setCurrentScreen(AppScreen.LOGIN);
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
  }, [inviteVisible, leaveChat, credentialsSave]);

  const isChatScreen = currentScreen === AppScreen.CHAT;
  // The chat has its own theme, so it says what the strip behind the clock and battery looks like.
  const chatTop = isChatScreen ? chatTheme : null;
  const statusLight = chatTop ? chatTop.mode === 'dark' : isDark || isChatScreen;

  if (!bootReady) {
    return (
      <>
        <SystemBars light={isDark} />
        <AppLoadingScreen message="Starting TalkieNest…" />
      </>
    );
  }

  if (forceUpdate?.required) {
    return (
      <>
        <SystemBars light={isDark} />
        <ForceUpdateScreen
          message={forceUpdate.message}
          storeUrl={forceUpdate.storeUrl}
          currentVersion={forceUpdate.currentVersion}
          minVersion={forceUpdate.minVersion}
        />
      </>
    );
  }

  return (
    <>
      <SystemBars light={statusLight} />
      <SafeAreaView
        style={{ flex: 1, backgroundColor: isChatScreen ? chatTop?.header ?? colors.chatBg : (isDark ? colors.exploreBg : colors.welcomeBgTop) }}
        edges={isChatScreen ? ['top', 'left', 'right'] : undefined}
      >
        <OfflineBanner />
        {currentScreen === AppScreen.WELCOME && (
          <WelcomeScreen onNavigate={handleNavigate} linkedInvite={linkedInvite} />
        )}
        {currentScreen === AppScreen.LOGIN && (
          <LoginScreen onLogin={handleLogin} onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.FORGOT_PASSWORD && (
          <ForgotPasswordScreen onDone={enterApp} onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.SIGNUP && (
          <SignupScreen onSignup={handleSignup} onNavigate={handleNavigate} linkedInvite={linkedInvite} />
        )}
        {currentScreen === AppScreen.QUICKSTART && (
          <QuickStartScreen onQuickStart={handleQuickStart} onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.EXPLORE && userProfile && (
          <ExploreScreen
            userProfile={userProfile}
            onlineCount={onlineCount}
            unreadMap={unreadMap}
            chatsVersion={chatsVersion}
            onStartSearching={() => {
              setFree();
              setCurrentScreen(AppScreen.SEARCHING);
            }}
            onNavigate={handleNavigate}
            onResumeChat={handleResumeChat}
            onChatDeleted={(friendId) => {
              markChatOpened(friendId);
            }}
            onOpenPeerChat={(peerId) => { void handleOpenPeerChat(peerId); }}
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
          <ChatScreen
            key={matchedFriend.roomId || matchedFriend.id || savedSessionId || 'chat'}
            userProfile={userProfile}
            matchedFriend={matchedFriend}
            initialMessages={chatInitialMessages}
            savedSessionId={savedSessionId}
            sessionIsLocked={chatSessionLocked}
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
            onThemeShown={setChatTheme}
            onSkip={leaveChat}
            onOpenCoins={leaveChatToCoins}
          />
        )}
        {currentScreen === AppScreen.CHAT && celebrateName !== null && (
          <MatchCelebration
            name={celebrateName}
            me={{ id: userProfile?.id, name: userProfile?.fullName, uri: userProfile?.avatarUri }}
            peer={{ id: matchedFriend?.id, name: celebrateName, uri: matchedFriend?.avatarUri }}
            onDone={() => setCelebrateName(null)}
          />
        )}

        <CredentialsSaveModal
          visible={!!credentialsSave}
          talkieId={credentialsSave?.talkieId || ''}
          password={credentialsSave?.password || ''}
          displayName={credentialsSave?.displayName || ''}
          onContinue={() => { void finishCredentialsSave(); }}
        />

        {/* Chat invite — only while free on Explore */}
        <Modal visible={inviteVisible} transparent animationType="fade">
          <View style={inviteStyles.overlay}>
            <View style={inviteStyles.card}>
              <View style={inviteStyles.iconWrap}>
                <MessageCircle size={28} color={colors.accent} />
              </View>
              <Text style={inviteStyles.title}>Start a chat?</Text>
              <Text style={inviteStyles.sub}>{inviteMessage}</Text>
              <GradientButton label="Connect now" onPress={acceptInvite} style={{ width: '100%' }} />
              <TouchableOpacity onPress={dismissInvite} style={inviteStyles.later}>
                <Text style={inviteStyles.laterText}>Later</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </>
  );
}

const createInviteStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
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
    backgroundColor: colors.modalBg,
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
  title: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.textDark },
  sub: { fontSize: fontSizes.sm, color: colors.textGray, textAlign: 'center', lineHeight: 20 },
  later: { paddingVertical: spacing.sm },
  laterText: { color: colors.textGray, fontWeight: '600', fontSize: fontSizes.sm },
}));
