import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, StatusBar, Pressable, TouchableOpacity,
  ScrollView, Keyboard, Platform, KeyboardEvent, Dimensions, BackHandler,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatMessage, MatchedFriend, UserProfile, PublicUserProfile } from '../types';
import { fetchChatReply } from '../services/chatApi';
import { saveChatSession, sessionIdForFriend } from '../services/chatHistoryService';
import {
  joinRoom, sendSocketMessage, sendDecision, deleteSocketMessage,
  onSocket, offSocket, reportUser, blockUser, unblockUser, fetchBlockStatus,
  connectSocket, sendGift, emitSocket, emitTyping, markMessagesSeen,
} from '../services/socketService';
import { sendMedia, getCoinWallet, unlockWelcomeBonus, claimWelcomeBonus } from '../services/coinsApi';
import { validateChatImage, validateChatVideo, videoUriToDataUri } from '../utils/mediaValidation';
import { colors } from '../theme';
import { CHAT_THEMES, DEFAULT_CHAT_THEME } from '../theme/chatThemes';
import ChatHeader from './chat/ChatHeader';
import MessageBubble from './chat/MessageBubble';
import ActionControlBar, { ContinueState } from './chat/ActionControlBar';
import TopDropdownMenu from './chat/TopDropdownMenu';
import ChatInputBar from './chat/ChatInputBar';
import { ViewOnceModal, CameraModal, DeleteModal, GiftModal, ThemePickerModal, PhotoPreviewModal, MediaFullscreenModal } from './chat/ChatModals';
import FriendProfileModal from './FriendProfileModal';
import AppDialog, { AppDialogConfig } from './ui/AppDialog';
import { fetchPublicProfile } from '../services/verificationApi';
import { getUserOnlineStatus } from '../services/matchApi';
import { dedupeSafeZoneNotices, isSafeZoneNotice, stripSafeZoneNotices } from '../utils/chatConstants';

import ChatSelectionBar from './chat/ChatSelectionBar';
import ExtensionPromptModal from './chat/ExtensionPromptModal';
import MessageInfoModal from './chat/MessageInfoModal';

const CHAT_SECONDS = 90;
const EXTENSION_SECONDS = 300;
const MAX_EXTENSIONS = 2;
const PHOTO_COST = 50;

interface Props {
  userProfile: UserProfile;
  matchedFriend: MatchedFriend;
  onExit: (keepConnection?: boolean) => void;
  onSkip: () => void;
  initialMessages?: ChatMessage[];
  savedSessionId?: string;
  otherUnreadCount?: number;
  onPressUnread?: () => void;
  inboxBanner?: {
    friendId: string;
    name: string;
    preview: string;
    count: number;
  } | null;
  onOpenInboxFriend?: (friendId: string) => void;
  onDismissInboxBanner?: () => void;
}

export default function ChatScreen({
  userProfile, matchedFriend, onExit, onSkip,
  initialMessages, savedSessionId,
  otherUnreadCount = 0,
  onPressUnread,
  inboxBanner,
  onOpenInboxFriend,
  onDismissInboxBanner,
}: Props) {
  const insets = useSafeAreaInsets();
  const roomId = matchedFriend.roomId;
  const isAiChat = matchedFriend.mode === 'ai_test';
  const isResumedSession = !!savedSessionId;
  const sessionId = savedSessionId || sessionIdForFriend(matchedFriend.id, isAiChat);
  const [secondsLeft, setSecondsLeft] = useState(CHAT_SECONDS);
  const [isSafeZone, setIsSafeZone] = useState(!!savedSessionId || !!(initialMessages?.length));
  const [continueState, setContinueState] = useState<ContinueState>('idle');
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [inputText, setInputText] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showViewOnceModal, setShowViewOnceModal] = useState(false);
  const [activeViewOnceMsg, setActiveViewOnceMsg] = useState<ChatMessage | null>(null);
  const [fullscreenMedia, setFullscreenMedia] = useState<{ uri: string; type: 'image' | 'video' } | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showPhotoPreview, setShowPhotoPreview] = useState(false);
  const [pendingMediaUri, setPendingMediaUri] = useState<string | null>(null);
  const [pendingMediaType, setPendingMediaType] = useState<'image' | 'video'>('image');
  const [pendingViewOnce, setPendingViewOnce] = useState(false);
  const [isSendingPhoto, setIsSendingPhoto] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig>({ visible: false, title: '', message: '' });
  const [errorMessage, setErrorMessage] = useState('');
  const [coinBalance, setCoinBalance] = useState(userProfile.coinsBalance ?? 0);
  const [welcomeBonusClaimed, setWelcomeBonusClaimed] = useState(userProfile.welcomeBonusClaimed ?? false);
  const [welcomeBonusUnlocked, setWelcomeBonusUnlocked] = useState(userProfile.welcomeBonusUnlocked ?? false);
  const [showDeleteOverlay, setShowDeleteOverlay] = useState(false);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [friendProfileVisible, setFriendProfileVisible] = useState(false);
  const [friendProfile, setFriendProfile] = useState<PublicUserProfile | null>(null);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [messagingBlocked, setMessagingBlocked] = useState(false);
  const [chatTheme, setChatTheme] = useState(DEFAULT_CHAT_THEME);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showExtensionPrompt, setShowExtensionPrompt] = useState(false);
  const [extensionCount, setExtensionCount] = useState(0);
  const [showMessageInfo, setShowMessageInfo] = useState(false);
  const [infoMessage, setInfoMessage] = useState<ChatMessage | null>(null);
  const [peerOnline, setPeerOnline] = useState<boolean | undefined>(undefined);
  const [peerVerified, setPeerVerified] = useState(!!matchedFriend.isVerified);
  const [peerAvatarUri, setPeerAvatarUri] = useState(matchedFriend.avatarUri);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const timerEndedRef = useRef(false);
  const sessionEndHandledRef = useRef(false);
  const extensionCountRef = useRef(0);
  const inExtensionRef = useRef(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (!initialMessages?.length) return roomId ? [] : [];
    if (savedSessionId) return stripSafeZoneNotices(initialMessages);
    return dedupeSafeZoneNotices(initialMessages);
  });
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const isSafeZoneRef = useRef(isSafeZone);
  isSafeZoneRef.current = isSafeZone;
  const scrollRef = useRef<ScrollView>(null);

  const showDialog = useCallback((
    title: string,
    message: string,
    variant: AppDialogConfig['variant'] = 'info',
    onConfirm?: () => void,
  ) => {
    setDialog({
      visible: true, title, message, variant,
      onConfirm: () => { setDialog((d) => ({ ...d, visible: false })); onConfirm?.(); },
      onCancel: () => setDialog((d) => ({ ...d, visible: false })),
    });
  }, []);

  const endChatSession = useCallback((reason: string, autoLeave = false) => {
    if (sessionEndHandledRef.current) return;
    sessionEndHandledRef.current = true;
    if (autoLeave) {
      setMessages((prev) => [...prev, {
        id: `msg-sys-end-${Date.now()}`,
        sender: 'system',
        text: reason,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
      setTimeout(() => onSkip(), 2200);
      return;
    }
    showDialog('Chat ended', reason, 'info', onSkip);
  }, [onSkip, showDialog]);

  useEffect(() => {
    extensionCountRef.current = extensionCount;
    inExtensionRef.current = extensionCount > 0 || secondsLeft > CHAT_SECONDS;
  }, [extensionCount, secondsLeft]);

  const keyboardOpen = keyboardHeight > 0;
  const friendName = matchedFriend.name || userProfile.fullName;

  const persistSession = useCallback(async () => {
    const conversation = messagesRef.current.filter(
      (m) => m.sender === 'user' || m.sender === 'matched',
    );
    if (conversation.length === 0) return;
    await saveChatSession({
      id: sessionId,
      friendId: matchedFriend.id,
      friendName: matchedFriend.name,
      friendGender: matchedFriend.gender,
      friendAge: matchedFriend.age,
      interests: matchedFriend.interests,
      messages: savedSessionId
        ? stripSafeZoneNotices(dedupeSafeZoneNotices(messagesRef.current))
        : dedupeSafeZoneNotices(messagesRef.current),
      savedAt: new Date().toISOString(),
      roomId: matchedFriend.roomId,
      isAiChat,
      isLocked: isSafeZoneRef.current,
    });
  }, [sessionId, matchedFriend, isAiChat, savedSessionId]);

  const handleExit = useCallback(async () => {
    await persistSession();
    const keepConnection = isSafeZoneRef.current && !!roomId && !isAiChat;
    onExit(keepConnection);
  }, [persistSession, onExit, roomId, isAiChat]);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  useEffect(() => {
    if (!matchedFriend.id || isAiChat) {
      setPeerOnline(undefined);
      return;
    }
    getUserOnlineStatus(matchedFriend.id).then(setPeerOnline).catch(() => setPeerOnline(false));
    const interval = setInterval(() => {
      getUserOnlineStatus(matchedFriend.id).then(setPeerOnline).catch(() => {});
    }, 15000);
    return () => clearInterval(interval);
  }, [matchedFriend.id, isAiChat]);

  // Keep peer Verified badge fresh (admin may approve after match)
  useEffect(() => {
    setPeerVerified(!!matchedFriend.isVerified);
    setPeerAvatarUri(matchedFriend.avatarUri);
    if (!matchedFriend.id || isAiChat) return;
    let cancelled = false;
    fetchPublicProfile(matchedFriend.id)
      .then((profile) => {
        if (cancelled) return;
        setPeerVerified(!!profile.isVerified);
        if (profile.avatarUri) setPeerAvatarUri(profile.avatarUri);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [matchedFriend.id, matchedFriend.isVerified, matchedFriend.avatarUri, isAiChat]);

  const refreshWallet = useCallback(async () => {
    const w = await getCoinWallet();
    setCoinBalance(w.balance);
    setWelcomeBonusClaimed(w.welcomeBonusClaimed);
    setWelcomeBonusUnlocked(w.welcomeBonusUnlocked);
    return w.balance;
  }, []);

  useEffect(() => {
    refreshWallet().catch(() => {});
  }, [refreshWallet]);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (e: KeyboardEvent) => {
      const { height, screenY } = e.endCoordinates;
      if (Platform.OS === 'android') {
        const windowH = Dimensions.get('window').height;
        const gapFromBottom = Math.round(windowH - screenY);
        // Sirf chhota buffer — zyada offset se box screen ke beech mein chala jata hai
        setKeyboardHeight(Math.max(height, gapFromBottom) + 6);
      } else {
        setKeyboardHeight(height);
      }
      scrollToEnd();
    };
    const onHide = () => setKeyboardHeight(0);

    const showSub = Keyboard.addListener(showEvt, onShow);
    const hideSub = Keyboard.addListener(hideEvt, onHide);
    return () => { showSub.remove(); hideSub.remove(); };
  }, [scrollToEnd]);

  useEffect(() => {
    if (!roomId) return;

    let mounted = true;
    connectSocket().then(() => {
      if (mounted) joinRoom(roomId);
    }).catch(() => {});

    const onTimer = (data: { secondsLeft: number }) => {
      if (isSafeZoneRef.current || inExtensionRef.current || extensionCountRef.current > 0) return;
      const secs = Math.max(0, Math.min(CHAT_SECONDS, data.secondsLeft));
      setSecondsLeft((prev) => (prev > CHAT_SECONDS ? prev : Math.min(prev, secs)));
    };
    const onNewMsg = (msg: ChatMessage & { roomId?: string }) => {
      // Ignore messages belonging to another room (handled as inbox unread in App)
      if (msg.roomId && roomId && msg.roomId !== roomId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      // Chat is open, so the incoming message is seen immediately
      if (msg.sender === 'matched' && !isAiChat) {
        markMessagesSeen(roomId, [msg.id]);
      }
    };
    const onHistory = (data: { messages: ChatMessage[] }) => {
      if (!data.messages?.length) return;
      setMessages((prev) => {
        if (isResumedSession && prev.length >= data.messages.length) return prev;
        if (!prev.length) return data.messages;
        const seen = new Set(prev.map((m) => m.id));
        const merged = [...prev];
        for (const m of data.messages) {
          if (!seen.has(m.id)) merged.push(m);
        }
        return merged;
      });
      if (!isAiChat) {
        const peerIds = data.messages.filter((m) => m.sender === 'matched').map((m) => m.id);
        markMessagesSeen(roomId, peerIds);
      }
    };
    const onMessagesSeen = (data: { messageIds?: string[] }) => {
      if (!data.messageIds?.length) return;
      const ids = new Set(data.messageIds);
      setMessages((prev) => prev.map((m) => (
        m.sender === 'user' && ids.has(m.id) ? { ...m, status: 'seen' as const } : m
      )));
    };
    const onMessageDeleted = (data: { messageId?: string; scope?: string }) => {
      if (!data.messageId || data.scope !== 'everyone') return;
      setMessages((prev) => prev.filter((m) => m.id !== data.messageId));
    };
    const onTyping = (data: { active: boolean }) => {
      // AI replies block the input while "thinking"; a real peer typing must not
      if (isAiChat) setIsEncrypting(data.active);
      else setPeerTyping(data.active);
    };
    const onLocked = (data: { text: string }) => {
      setIsSafeZone(true);
      setContinueState('idle');
      unlockWelcomeBonus().then((w) => {
        setWelcomeBonusUnlocked(w.welcomeBonusUnlocked);
      }).catch(() => {});
      // Inbox resume: room is already locked — don't repeat the Safe Zone banner.
      if (!isResumedSession) {
        setMessages((prev) => {
          if (prev.some((m) => m.sender === 'system' && isSafeZoneNotice(m.text))) return prev;
          return [...prev, {
            id: `msg-sys-${Date.now()}`, sender: 'system', text: data.text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          }];
        });
      }
      setTimeout(() => { void persistSession(); }, 0);
    };
    const onPeerContinue = (data: { message?: string }) => {
      const text = data.message || 'Would you like to continue chat?';
      setContinueState('peer_asked');
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.sender === 'system' && last.text === text) return prev;
        return [...prev, {
          id: `msg-sys-${Date.now()}`, sender: 'system', text,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }];
      });
    };
    const onContinueWaiting = () => setContinueState('waiting_peer');
    const onWiped = () => {
      endChatSession('This conversation has ended.');
    };
    const onGiftSent = (data: { balance: number }) => setCoinBalance(data.balance);
    const onCoinsUpdated = (data: { balance: number }) => setCoinBalance(data.balance);
    const onError = (data: { error?: string }) => {
      if (!data.error) return;
      setErrorMessage(data.error);
      setTimeout(() => setErrorMessage(''), 4500);
    };
    const onAck = (msg: ChatMessage) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, { ...msg, sender: 'user' }];
      });
    };
    const onPeerStatus = (data: { userId?: string; online?: boolean }) => {
      if (data.userId === matchedFriend.id) setPeerOnline(!!data.online);
    };
    const onViewOnceOpened = (data: { messageId?: string }) => {
      if (!data.messageId) return;
      setMessages((prev) => prev.map((m) => (
        m.id === data.messageId
          ? {
            ...m,
            viewOnceState: 'viewed' as const,
            text: m.type === 'view-once' ? 'VIEW ONCE' : m.text,
            readAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          }
          : m
      )));
    };
    const onRoomUnavailable = () => {
      endChatSession('This session ended. Start a new search to connect again.');
    };
    const onChatBlockStatus = (data: {
      blockedEitherWay?: boolean;
      blockedByMe?: boolean;
    }) => {
      if (typeof data.blockedByMe === 'boolean') setBlockedByMe(data.blockedByMe);
      if (typeof data.blockedEitherWay === 'boolean') {
        setMessagingBlocked(data.blockedEitherWay);
        if (data.blockedEitherWay) {
          setErrorMessage(data.blockedByMe
            ? 'You blocked this user. Unblock to message again.'
            : 'Messaging is unavailable with this user.');
        } else {
          setErrorMessage('');
        }
      }
    };

    onSocket('timer_tick', onTimer as (...args: unknown[]) => void);
    onSocket('new_message', onNewMsg as (...args: unknown[]) => void);
    onSocket('chat_history', onHistory as (...args: unknown[]) => void);
    onSocket('typing', onTyping as (...args: unknown[]) => void);
    onSocket('session_locked', onLocked as (...args: unknown[]) => void);
    onSocket('session_wiped', onWiped as (...args: unknown[]) => void);
    onSocket('message_ack', onAck as (...args: unknown[]) => void);
    onSocket('peer_continue_request', onPeerContinue as (...args: unknown[]) => void);
    onSocket('continue_waiting', onContinueWaiting as (...args: unknown[]) => void);
    onSocket('gift_sent', onGiftSent as (...args: unknown[]) => void);
    onSocket('coins_updated', onCoinsUpdated as (...args: unknown[]) => void);
    onSocket('error_message', onError as (...args: unknown[]) => void);
    onSocket('peer_status', onPeerStatus as (...args: unknown[]) => void);
    onSocket('view_once_opened', onViewOnceOpened as (...args: unknown[]) => void);
    onSocket('room_unavailable', onRoomUnavailable as (...args: unknown[]) => void);
    onSocket('messages_seen', onMessagesSeen as (...args: unknown[]) => void);
    onSocket('message_deleted', onMessageDeleted as (...args: unknown[]) => void);
    onSocket('chat_block_status', onChatBlockStatus as (...args: unknown[]) => void);

    return () => {
      mounted = false;
      offSocket('timer_tick', onTimer as (...args: unknown[]) => void);
      offSocket('new_message', onNewMsg as (...args: unknown[]) => void);
      offSocket('chat_history', onHistory as (...args: unknown[]) => void);
      offSocket('typing', onTyping as (...args: unknown[]) => void);
      offSocket('session_locked', onLocked as (...args: unknown[]) => void);
      offSocket('session_wiped', onWiped as (...args: unknown[]) => void);
      offSocket('message_ack', onAck as (...args: unknown[]) => void);
      offSocket('peer_continue_request', onPeerContinue as (...args: unknown[]) => void);
      offSocket('continue_waiting', onContinueWaiting as (...args: unknown[]) => void);
      offSocket('gift_sent', onGiftSent as (...args: unknown[]) => void);
      offSocket('coins_updated', onCoinsUpdated as (...args: unknown[]) => void);
      offSocket('error_message', onError as (...args: unknown[]) => void);
      offSocket('peer_status', onPeerStatus as (...args: unknown[]) => void);
      offSocket('view_once_opened', onViewOnceOpened as (...args: unknown[]) => void);
      offSocket('room_unavailable', onRoomUnavailable as (...args: unknown[]) => void);
      offSocket('messages_seen', onMessagesSeen as (...args: unknown[]) => void);
      offSocket('message_deleted', onMessageDeleted as (...args: unknown[]) => void);
      offSocket('chat_block_status', onChatBlockStatus as (...args: unknown[]) => void);
    };
  }, [roomId, onSkip, isResumedSession, isAiChat, matchedFriend.id, persistSession, endChatSession]);

  useEffect(() => {
    if (messages.length === 0) return;
    const timer = setTimeout(() => { void persistSession(); }, 500);
    return () => clearTimeout(timer);
  }, [messages, persistSession]);

  useEffect(() => {
    if (isSafeZone || savedSessionId || showExtensionPrompt) return;

    timerEndedRef.current = false;

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!timerEndedRef.current && !isSafeZoneRef.current) {
            timerEndedRef.current = true;
            if (extensionCount >= MAX_EXTENSIONS) {
              endChatSession('Time is up — you used both 5-minute extensions. Leaving chat...', true);
            } else {
              setShowExtensionPrompt(true);
            }
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isSafeZone, savedSessionId, extensionCount, showExtensionPrompt, endChatSession]);

  useEffect(() => () => { void persistSession(); }, [persistSession]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      void handleExit();
      return true;
    });
    return () => sub.remove();
  }, [handleExit]);

  useEffect(() => { scrollToEnd(); }, [messages, isEncrypting, peerTyping, inputText, keyboardHeight, scrollToEnd]);

  useEffect(() => {
    if (isAiChat && messages.length === 0 && !initialMessages?.length) {
      setMessages([{
        id: 'msg-welcome', sender: 'matched',
        text: 'Hey! 👋',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
    }
  }, [isAiChat, initialMessages, messages.length]);

  const clearSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const handleOpenViewOnce = useCallback((msg: ChatMessage) => {
    if (msg.viewOnceState === 'viewed' || msg.readAt || msg.text === 'VIEW ONCE') return;
    setActiveViewOnceMsg(msg);
    setShowViewOnceModal(true);
    const openedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    emitSocket('view_once_opened', { messageId: msg.id });
    setMessages((prev) => prev.map((m) => (
      m.id === msg.id ? { ...m, readAt: openedAt } : m
    )));
  }, []);

  const handleOpenMedia = useCallback((msg: ChatMessage) => {
    if (!msg.text || msg.text === 'VIEW ONCE') return;
    const isVideo = msg.type === 'video' || msg.mediaType === 'video';
    setFullscreenMedia({ uri: msg.text, type: isVideo ? 'video' : 'image' });
  }, []);

  const closeViewOnceModal = useCallback(() => {
    if (!activeViewOnceMsg) {
      setShowViewOnceModal(false);
      return;
    }
    const msgId = activeViewOnceMsg.id;
    setShowViewOnceModal(false);
    setActiveViewOnceMsg(null);
    setMessages((prev) => prev.map((m) => (
      m.id === msgId
        ? { ...m, viewOnceState: 'viewed' as const, text: 'VIEW ONCE', readAt: m.readAt || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
        : m
    )));
  }, [activeViewOnceMsg]);

  const closeMenus = () => {
    setShowMenu(false);
    setShowPlusMenu(false);
  };

  useEffect(() => {
    const onBackPress = () => {
      if (showDeleteOverlay) {
        setShowDeleteOverlay(false);
        return true;
      }
      if (showViewOnceModal) {
        closeViewOnceModal();
        return true;
      }
      if (showPhotoPreview) {
        setShowPhotoPreview(false);
        setPendingMediaUri(null);
        return true;
      }
      if (showCameraModal) {
        setShowCameraModal(false);
        return true;
      }
      if (showGiftModal) {
        setShowGiftModal(false);
        return true;
      }
      if (showThemeModal) {
        setShowThemeModal(false);
        return true;
      }
      if (showMenu) {
        setShowMenu(false);
        return true;
      }
      if (showPlusMenu) {
        setShowPlusMenu(false);
        return true;
      }
      if (selectionMode) {
        clearSelection();
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [
    showDeleteOverlay,
    showViewOnceModal,
    showPhotoPreview,
    showCameraModal,
    showGiftModal,
    showThemeModal,
    showMenu,
    showPlusMenu,
    selectionMode,
    closeViewOnceModal,
  ]);

  const handleMessageLongPress = (id: string) => {
    setSelectionMode(true);
    setSelectedIds(new Set([id]));
  };

  const handleMessagePress = (id: string) => {
    if (!selectionMode) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      if (next.size === 0) setSelectionMode(false);
      return next;
    });
  };

  const handleExtensionYes = () => {
    setShowExtensionPrompt(false);
    timerEndedRef.current = false;
    setExtensionCount((c) => c + 1);
    setSecondsLeft(EXTENSION_SECONDS);
    setMessages((prev) => [...prev, {
      id: `msg-sys-ext-${Date.now()}`, sender: 'system',
      text: '⏱ +5 minutes added. Keep chatting!',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);
  };

  const handleExtensionNo = () => {
    setShowExtensionPrompt(false);
    onSkip();
  };

  const pickMedia = useCallback(async () => {
    setShowCameraModal(false);

    if (!roomId || isAiChat) {
      showDialog('Real chat only', 'Photos and videos can only be sent in a live chat.', 'info');
      return;
    }

    const camPerm = await ImagePicker.requestCameraPermissionsAsync();
    if (!camPerm.granted) {
      showDialog('Permission needed', 'Allow camera access to take a photo or video.', 'info');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: false,
      quality: 0.45,
      base64: true,
      videoMaxDuration: 30,
    });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const isVideo = asset.type === 'video';
    const uri = !isVideo && asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;

    try {
      if (isVideo) {
        await validateChatVideo(uri, asset.duration ?? undefined);
      } else {
        await validateChatImage(uri);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'This media cannot be sent.';
      showDialog('Invalid media', msg, 'error');
      return;
    }

    setPendingMediaUri(uri);
    setPendingMediaType(isVideo ? 'video' : 'image');
    setPendingViewOnce(false);
    setShowPhotoPreview(true);
  }, [roomId, isAiChat, showDialog]);

  const confirmPendingPhoto = useCallback(async () => {
    if (!roomId || !pendingMediaUri || isSendingPhoto) return;

    setIsSendingPhoto(true);
    try {
      const balance = await refreshWallet();
      if (balance < PHOTO_COST) {
        setShowPhotoPreview(false);
        setPendingMediaUri(null);
        setShowCameraModal(true);
        showDialog('Need coins', `You need ${PHOTO_COST} coins to send media. You have ${balance}.`, 'info');
        return;
      }

      let mediaRef = pendingMediaUri;
      if (pendingMediaType === 'video') {
        await validateChatVideo(pendingMediaUri);
        mediaRef = await videoUriToDataUri(pendingMediaUri);
      } else {
        await validateChatImage(pendingMediaUri);
      }

      const { balance: newBalance, message } = await sendMedia(
        roomId, mediaRef, pendingMediaType, pendingViewOnce,
      );
      setCoinBalance(newBalance);
      const timeStr = message?.timestamp
        || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const msgType = pendingViewOnce ? 'view-once' : pendingMediaType;
      setMessages((prev) => [...prev, {
        id: message?.id || `media-${Date.now()}`,
        sender: 'user',
        text: message?.text || mediaRef,
        type: (message?.type as ChatMessage['type']) || msgType,
        mediaType: pendingMediaType,
        timestamp: timeStr,
      }]);
      setShowPhotoPreview(false);
      setPendingMediaUri(null);
      setPendingViewOnce(false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Please try again.';
      showDialog('Could not send', msg, 'error');
    } finally {
      setIsSendingPhoto(false);
    }
  }, [roomId, pendingMediaUri, pendingMediaType, pendingViewOnce, isSendingPhoto, refreshWallet, showDialog]);

  const retakePendingPhoto = useCallback(async () => {
    setShowPhotoPreview(false);
    setPendingMediaUri(null);
    await pickMedia();
  }, [pickMedia]);

  const openSelectionInfo = () => {
    if (selectedIds.size !== 1) return;
    const id = [...selectedIds][0];
    const msg = messages.find((m) => m.id === id);
    if (msg) {
      setInfoMessage(msg);
      setShowMessageInfo(true);
    }
  };

  const openSelectionDelete = () => {
    if (selectedIds.size === 0) return;
    setShowDeleteOverlay(true);
  };

  const openSelectionReply = () => {
    if (selectedIds.size !== 1) return;
    const id = [...selectedIds][0];
    const msg = messages.find((m) => m.id === id);
    clearSelection();
    if (msg && msg.sender !== 'system') setReplyTo(msg);
  };

  const runDelete = (scope: 'me' | 'everyone') => {
    const idsToDelete = selectionMode ? [...selectedIds] : [messages[messages.length - 1]?.id].filter(Boolean) as string[];
    setShowDeleteOverlay(false);
    if (scope === 'everyone') {
      idsToDelete.forEach((id) => { if (roomId) deleteSocketMessage(id, 'everyone'); });
      setMessages((prev) => prev.filter((m) => !idsToDelete.includes(m.id)));
      clearSelection();
    } else {
      idsToDelete.forEach((id) => { if (roomId) deleteSocketMessage(id, 'me'); });
      setMessages((prev) => prev.filter((m) => !idsToDelete.includes(m.id)));
      clearSelection();
    }
  };

  const stopTyping = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (isTypingRef.current && roomId && !isAiChat) {
      isTypingRef.current = false;
      emitTyping(roomId, false);
    }
  }, [roomId, isAiChat]);

  const handleInputChange = useCallback((text: string) => {
    setInputText(text);
    if (!roomId || isAiChat) return;
    if (text.length > 0 && !isTypingRef.current) {
      isTypingRef.current = true;
      emitTyping(roomId, true);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        emitTyping(roomId, false);
      }
    }, 1800);
  }, [roomId, isAiChat]);

  useEffect(() => () => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
  }, []);

  // Safety net: clear the typing dots if the peer's "stopped typing" event is lost
  useEffect(() => {
    if (!peerTyping) return;
    const t = setTimeout(() => setPeerTyping(false), 6000);
    return () => clearTimeout(t);
  }, [peerTyping]);

  const handleSendMessage = async () => {
    if (!inputText.trim() || isEncrypting) return;
    if (messagingBlocked) {
      setErrorMessage(blockedByMe
        ? 'You blocked this user. Unblock to message again.'
        : 'Messaging is unavailable with this user.');
      return;
    }
    if (/\d/.test(inputText)) {
      setErrorMessage('Phone numbers are not allowed for your safety.');
      setTimeout(() => setErrorMessage(''), 4500);
      return;
    }
    const userMsgText = inputText;
    const activeReply = replyTo;
    setInputText('');
    setErrorMessage('');
    setShowPlusMenu(false);
    setReplyTo(null);
    stopTyping();

    if (roomId && !isAiChat) {
      sendSocketMessage(
        roomId,
        userMsgText,
        undefined,
        activeReply
          ? { id: activeReply.id, text: activeReply.text, sender: activeReply.sender as 'user' | 'matched' }
          : undefined,
      );
      return;
    }

    if (isAiChat) {
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const userMsg: ChatMessage = {
        id: `msg-user-${Date.now()}`, sender: 'user', text: userMsgText, timestamp: timeStr,
        replyTo: activeReply
          ? { id: activeReply.id, text: activeReply.text, sender: activeReply.sender as 'user' | 'matched' }
          : undefined,
      };
      const updated = [...messages, userMsg];
      setMessages(updated);
      setIsEncrypting(true);
      const replyText = await fetchChatReply(updated, friendName, matchedFriend.interests);
      setMessages((prev) => [...prev, {
        id: `msg-matched-${Date.now()}`, sender: 'matched', text: replyText, timestamp: timeStr,
      }]);
      setIsEncrypting(false);
      return;
    }

    showDialog('Chat unavailable', 'Could not reach this person. Open the chat from History or start a new search.', 'info');
  };

  const handleAgreeContinue = () => {
    unlockWelcomeBonus().then((w) => {
      setWelcomeBonusUnlocked(w.welcomeBonusUnlocked);
    }).catch(() => {});
    if (roomId) {
      sendDecision(roomId, 'agree');
      setContinueState('waiting_peer');
      return;
    }
    setIsSafeZone(true);
    setMessages((prev) => {
      if (prev.some((m) => m.sender === 'system' && isSafeZoneNotice(m.text))) return prev;
      return [...prev, {
        id: `msg-sys-${Date.now()}`, sender: 'system',
        text: '🔒 Safe Zone — you both agreed to keep chatting. Timer paused.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }];
    });
  };

  const handleSkip = () => {
    if (roomId) sendDecision(roomId, 'skip');
    onSkip();
  };

  const handleOpenGift = () => {
    if (messagingBlocked) {
      showDialog(
        'Messaging blocked',
        blockedByMe
          ? 'Unblock this user to send gifts again.'
          : 'You cannot send gifts to this user.',
        'info',
      );
      return;
    }
    if (isAiChat || !roomId) {
      showDialog('Gift unavailable', 'Gift could not be sent right now. Please try again.', 'info');
      return;
    }
    if (coinBalance < 50) {
      showDialog('Need coins', 'You need at least 50 coins to send a gift.', 'info');
      return;
    }
    setShowGiftModal(true);
  };

  const handleSendGift = (amount: number) => {
    if (!roomId) return;
    sendGift(roomId, amount);
    setShowGiftModal(false);
    setShowPlusMenu(false);
  };

  const sendSpecialMessage = (prefix: string, payload: string) => {
    if (prefix === '[GIFT]') return;
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const text = `${prefix} ${payload}`;
    if (roomId && !isAiChat) { sendSocketMessage(roomId, text); setShowPlusMenu(false); return; }
    if (!isAiChat) return;
    setMessages((prev) => [...prev, { id: `msg-spec-${Date.now()}`, sender: 'user', text, timestamp: timeStr }]);
    setShowPlusMenu(false);
    setIsEncrypting(true);
    setTimeout(() => {
      setMessages((prev) => [...prev, {
        id: `msg-reply-${Date.now()}`, sender: 'matched',
        text: 'Haha nice one 😄', timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }]);
      setIsEncrypting(false);
    }, 1200);
  };

  const refreshBlockStatus = useCallback(async () => {
    if (!matchedFriend.id || isAiChat) {
      setBlockedByMe(false);
      setMessagingBlocked(false);
      return;
    }
    try {
      const status = await fetchBlockStatus(matchedFriend.id);
      setBlockedByMe(!!status.blockedByMe);
      setMessagingBlocked(!!status.blockedEitherWay);
      if (status.blockedEitherWay) {
        setErrorMessage(status.blockedByMe
          ? 'You blocked this user. Unblock to message again.'
          : 'Messaging is unavailable with this user.');
      }
    } catch {
      /* ignore — live enforcement is still server-side */
    }
  }, [matchedFriend.id, isAiChat]);

  useEffect(() => {
    void refreshBlockStatus();
  }, [refreshBlockStatus]);

  const handleReport = async () => {
    try {
      if (matchedFriend.id && matchedFriend.chatId) {
        await reportUser(matchedFriend.id, matchedFriend.chatId);
      }
    } catch { /* ignore */ }
    showDialog('Reported', 'User has been reported.', 'success');
    handleSkip();
  };

  const handleBlock = () => {
    if (matchedFriend.id && !isAiChat) {
      setBlockedByMe(true);
      setMessagingBlocked(true);
      blockUser(matchedFriend.id).catch(() => {});
    }
    showDialog('Blocked', `${friendName} has been blocked. They can't message you, and you won't be matched again.`, 'info');
    handleSkip();
  };

  const handleUnblock = async () => {
    if (!matchedFriend.id || isAiChat) return;
    try {
      await unblockUser(matchedFriend.id);
      setBlockedByMe(false);
      setMessagingBlocked(false);
      setErrorMessage('');
      setFriendProfileVisible(false);
      showDialog('Unblocked', `${friendName} has been unblocked. You can message again.`, 'success');
    } catch (e: unknown) {
      showDialog('Unblock failed', e instanceof Error ? e.message : 'Please try again.', 'error');
    }
  };

  const openFriendProfile = async () => {
    const fallback: PublicUserProfile = {
      id: matchedFriend.id,
      userId: matchedFriend.displayId || matchedFriend.name,
      displayName: matchedFriend.name,
      age: matchedFriend.age,
      gender: matchedFriend.gender,
      interests: matchedFriend.interests,
      isVerified: peerVerified,
      avatarUri: peerAvatarUri || matchedFriend.avatarUri,
    };

    if (isAiChat) {
      setFriendProfile(fallback);
      setFriendProfileVisible(true);
      return;
    }

    try {
      const profile = await fetchPublicProfile(matchedFriend.id);
      setPeerVerified(!!profile.isVerified);
      if (profile.avatarUri) setPeerAvatarUri(profile.avatarUri);
      setFriendProfile(profile);
    } catch {
      setFriendProfile(fallback);
    }
    setFriendProfileVisible(true);
  };

  const handleOpenCamera = async () => {
    setShowPlusMenu(false);
    if (messagingBlocked) {
      showDialog(
        'Messaging blocked',
        blockedByMe
          ? 'Unblock this user to send media again.'
          : 'You cannot send messages to this user.',
        'info',
      );
      return;
    }
    try {
      const balance = await refreshWallet();
      if (balance < PHOTO_COST) {
        setShowCameraModal(true);
        return;
      }
      await pickMedia();
    } catch {
      showDialog('Could not check coins', 'Please try again.', 'error');
    }
  };

  const handleClaimWelcomeFromChat = async () => {
    try {
      const w = await claimWelcomeBonus();
      setCoinBalance(w.balance);
      setWelcomeBonusClaimed(w.welcomeBonusClaimed);
      setWelcomeBonusUnlocked(w.welcomeBonusUnlocked);
      setShowCameraModal(false);
      showDialog('Done!', '1,000 coins added to your wallet.', 'success');
    } catch (e: unknown) {
      showDialog('Not yet', e instanceof Error ? e.message : 'Could not claim bonus', 'error');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: chatTheme.bg }]}>
      <StatusBar barStyle={chatTheme.statusBar} backgroundColor={chatTheme.header} />

      {selectionMode ? (
        <ChatSelectionBar
          count={selectedIds.size}
          theme={chatTheme}
          onCancel={clearSelection}
          onInfo={openSelectionInfo}
          onReply={openSelectionReply}
          onDelete={openSelectionDelete}
        />
      ) : (
        <>
        <ChatHeader
          friendName={friendName}
          avatarUri={peerAvatarUri || matchedFriend.avatarUri}
          secondsLeft={secondsLeft}
          isSafeZone={isSafeZone}
          showMenu={showMenu}
          theme={chatTheme}
          isVerified={peerVerified}
          peerOnline={isAiChat ? true : peerOnline}
          otherUnreadCount={otherUnreadCount}
          onExit={handleExit}
          onPressUnread={onPressUnread}
          onToggleMenu={() => { setShowMenu((v) => !v); setShowPlusMenu(false); }}
          onPressName={openFriendProfile}
        />
        {inboxBanner && (
          <TouchableOpacity
            style={styles.inboxBanner}
            activeOpacity={0.9}
            onPress={() => onOpenInboxFriend?.(inboxBanner.friendId)}
          >
            <View style={styles.inboxBannerTextCol}>
              <Text style={styles.inboxBannerName} numberOfLines={1}>{inboxBanner.name}</Text>
              <Text style={styles.inboxBannerPreview} numberOfLines={1}>{inboxBanner.preview}</Text>
            </View>
            <View style={styles.inboxBannerBadge}>
              <Text style={styles.inboxBannerBadgeText}>
                {inboxBanner.count > 99 ? '99+' : inboxBanner.count}
              </Text>
            </View>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation?.();
                onDismissInboxBanner?.();
              }}
              hitSlop={10}
              style={styles.inboxBannerClose}
            >
              <Text style={styles.inboxBannerCloseText}>✕</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        )}
        </>
      )}

      <TopDropdownMenu
        visible={showMenu}
        onClose={() => setShowMenu(false)}
        onReport={handleReport}
        onBlock={handleBlock}
        onUnblock={() => { void handleUnblock(); }}
        isBlockedByMe={blockedByMe}
      />

      <Pressable style={styles.messagesWrap} onPress={closeMenus}>
        <ScrollView
          ref={scrollRef}
          style={[styles.messages, { backgroundColor: chatTheme.bg }]}
          contentContainerStyle={styles.messagesContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onContentSizeChange={scrollToEnd}
        >
          {messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              theme={chatTheme}
              isSelected={selectedIds.has(msg.id)}
              selectionMode={selectionMode}
              onOpenViewOnce={handleOpenViewOnce}
              onOpenMedia={handleOpenMedia}
              onLongPress={() => handleMessageLongPress(msg.id)}
              onPress={() => handleMessagePress(msg.id)}
            />
          ))}
          {(isEncrypting || peerTyping) && (
            <View style={[styles.typing, { backgroundColor: chatTheme.peerBubble, borderColor: chatTheme.border }]}>
              <View style={styles.typingDots}>
                <View style={styles.dot} />
                <View style={[styles.dot, styles.dotMid]} />
                <View style={[styles.dot, styles.dotLast]} />
              </View>
            </View>
          )}
        </ScrollView>
      </Pressable>

      <View style={[
        styles.footer,
        {
          backgroundColor: chatTheme.header,
          borderTopColor: chatTheme.border,
          marginBottom: keyboardHeight,
          paddingBottom: keyboardOpen ? 4 : Math.max(insets.bottom, 8),
        },
      ]}>
        {!isSafeZone && !keyboardOpen && (
          <ActionControlBar
            isSafeZone={isSafeZone}
            continueState={continueState}
            theme={chatTheme}
            onSkip={handleSkip}
            onAgree={handleAgreeContinue}
          />
        )}
        <ChatInputBar
          theme={chatTheme}
          inputText={inputText}
          errorMessage={errorMessage}
          showPlusMenu={showPlusMenu}
          coinBalance={coinBalance}
          canSend={!!inputText.trim() && !isEncrypting && !messagingBlocked}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onChangeText={handleInputChange}
          onTogglePlusMenu={() => { setShowPlusMenu((v) => !v); setShowMenu(false); }}
          onSend={handleSendMessage}
          onOpenCamera={handleOpenCamera}
          onOpenGift={handleOpenGift}
          onSendSpecial={sendSpecialMessage}
        />
      </View>

      <AppDialog {...dialog} />

      <PhotoPreviewModal
        visible={showPhotoPreview}
        mediaUri={pendingMediaUri || ''}
        mediaType={pendingMediaType}
        viewOnce={pendingViewOnce}
        sending={isSendingPhoto}
        onViewOnceChange={setPendingViewOnce}
        onRetake={retakePendingPhoto}
        onSend={confirmPendingPhoto}
        onClose={() => {
          setShowPhotoPreview(false);
          setPendingMediaUri(null);
          setPendingViewOnce(false);
        }}
      />
      <ViewOnceModal
        visible={showViewOnceModal}
        mediaUri={activeViewOnceMsg?.text}
        mediaType={activeViewOnceMsg?.mediaType === 'video' ? 'video' : 'image'}
        onClose={closeViewOnceModal}
      />
      <MediaFullscreenModal
        visible={!!fullscreenMedia}
        mediaUri={fullscreenMedia?.uri}
        mediaType={fullscreenMedia?.type ?? 'image'}
        onClose={() => setFullscreenMedia(null)}
      />
      <CameraModal
        visible={showCameraModal}
        coinBalance={coinBalance}
        welcomeBonusClaimed={welcomeBonusClaimed}
        welcomeBonusUnlocked={welcomeBonusUnlocked}
        onClose={() => setShowCameraModal(false)}
        onSendPhoto={() => { setShowCameraModal(false); void pickMedia(); }}
        onClaimWelcome={handleClaimWelcomeFromChat}
        onOpenCoins={() => {
          setShowCameraModal(false);
          showDialog('Get coins', 'Leave chat and tap Upgrade on the home screen.', 'info');
        }}
      />
      <ThemePickerModal
        visible={showThemeModal}
        activeThemeId={chatTheme.id}
        onClose={() => setShowThemeModal(false)}
        onSelectTheme={(id) => {
          if (!id) {
            setChatTheme(DEFAULT_CHAT_THEME);
            return;
          }
          const t = CHAT_THEMES.find((x) => x.id === id);
          if (t) setChatTheme(t);
        }}
      />
      <GiftModal
        visible={showGiftModal}
        coinBalance={coinBalance}
        receiverLabel={friendName}
        onClose={() => setShowGiftModal(false)}
        onSend={handleSendGift}
      />
      <DeleteModal
        visible={showDeleteOverlay}
        onClose={() => setShowDeleteOverlay(false)}
        onDeleteForMe={() => runDelete('me')}
        onDeleteForEveryone={() => runDelete('everyone')}
      />

      <FriendProfileModal
        visible={friendProfileVisible}
        profile={friendProfile}
        peerOnline={isAiChat ? true : peerOnline}
        onClose={() => setFriendProfileVisible(false)}
        showBlockActions={!isAiChat && !!matchedFriend.id}
        isBlockedByMe={blockedByMe}
        onBlock={() => {
          setFriendProfileVisible(false);
          handleBlock();
        }}
        onUnblock={() => { void handleUnblock(); }}
      />

      <ExtensionPromptModal
        visible={showExtensionPrompt}
        round={extensionCount}
        onYes={handleExtensionYes}
        onNo={handleExtensionNo}
      />

      <MessageInfoModal
        visible={showMessageInfo}
        message={infoMessage}
        onClose={() => setShowMessageInfo(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  messagesWrap: { flex: 1 },
  messages: { flex: 1 },
  messagesContent: { paddingHorizontal: 12, paddingVertical: 8, paddingBottom: 16, flexGrow: 1 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  typing: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, borderTopLeftRadius: 4, marginBottom: 4,
    borderWidth: 1,
  },
  typingDots: { flexDirection: 'row', gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.primary, opacity: 0.4 },
  dotMid: { opacity: 0.7 },
  dotLast: { opacity: 1 },
  inboxBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 10,
    marginBottom: 6,
    marginTop: 2,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: 'rgba(244,63,94,0.35)',
  },
  inboxBannerTextCol: { flex: 1, minWidth: 0 },
  inboxBannerName: { color: '#fff', fontSize: 13, fontWeight: '800' },
  inboxBannerPreview: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  inboxBannerBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inboxBannerBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  inboxBannerClose: { padding: 4 },
  inboxBannerCloseText: { color: '#94a3b8', fontSize: 14, fontWeight: '700' },
});
