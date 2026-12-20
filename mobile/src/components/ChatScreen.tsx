import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  StyleSheet,
  StatusBar,
  Pressable,
  TouchableOpacity,
  FlatList,
  Keyboard,
  Platform,
  KeyboardEvent,
  Dimensions,
  BackHandler,
} from 'react-native';
import { Text } from './ui/AppText';
import * as ImagePicker from 'expo-image-picker';
import { shrinkPickedImages } from '../utils/pickImage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatMessage, MatchedFriend, UserProfile, PublicUserProfile } from '../types';
import { fetchChatReply } from '../services/chatApi';
import {
  saveChatSession,
  deleteChatSession,
  sessionIdForFriend,
  firstValidIso,
  lastMessageAtFromMessages,
} from '../services/chatHistoryService';
import {
  joinRoom, sendSocketMessage, sendDecision, deleteSocketMessage,
  onSocket, offSocket, reportUser, blockUser, unblockUser, fetchBlockStatus,
  connectSocket, sendGift, emitSocket, emitTyping, markMessagesSeen,
  isSocketConnected,
} from '../services/socketService';
import { sendMedia, getCoinWallet, unlockWelcomeBonus, claimWelcomeBonus } from '../services/coinsApi';
import { validateChatImage, validateChatVideo, videoUriToDataUri } from '../utils/mediaValidation';
import { colors, fontSizes } from '../theme';
import { getChatThemeById } from '../theme/chatThemes';
import { useAppTheme } from '../context/ThemeContext';
import { useNetwork } from '../context/NetworkContext';
import { useChatScreenProtection, useChatScreenshotAlert } from '../hooks/useChatScreenProtection';
import ChatHeader from './chat/ChatHeader';
import MessageBubble from './chat/MessageBubble';
import ActionControlBar, { ContinueState } from './chat/ActionControlBar';
import TopDropdownMenu from './chat/TopDropdownMenu';
import ReportReasonModal from './chat/ReportReasonModal';
import type { ReportReasonId } from '../constants/reportReasons';
import ChatInputBar from './chat/ChatInputBar';
import { ViewOnceModal, CameraModal, DeleteModal, GiftModal, PhotoPreviewModal, MediaFullscreenModal } from './chat/ChatModals';
import FriendProfileModal from './FriendProfileModal';
import AppDialog, { AppDialogConfig } from './ui/AppDialog';
import { fetchPublicProfile } from '../services/verificationApi';
import { getUserOnlineStatus } from '../services/matchApi';
import {
  compareChatMessagesByTime,
  dedupeSafeZoneNotices,
  isSafeZoneNotice,
  looksLikePhoneNumber,
  stripSafeZoneNotices,
} from '../utils/chatConstants';
import { toUserMessage, USER_ERROR } from '../utils/userFacingError';

import ChatSelectionBar from './chat/ChatSelectionBar';
import ExtensionPromptModal from './chat/ExtensionPromptModal';
import MessageInfoModal from './chat/MessageInfoModal';
import SkipUndoSnackbar from './chat/SkipUndoSnackbar';
import { hapticLight } from '../utils/haptics';

const CHAT_SECONDS = 90;
const EXTENSION_SECONDS = 300;
/** Undo window after tapping Skip. The skip decision is only sent once it expires. */
const SKIP_UNDO_MS = 3000;
const MAX_EXTENSIONS = 2;
const PHOTO_COST = 50;
const EXTENSION_NOTICE = '⏱ +5 minutes added. Keep chatting!';

function isExtensionNoticeText(text?: string): boolean {
  return !!text && text.includes('+5 minutes added');
}

interface Props {
  userProfile: UserProfile;
  matchedFriend: MatchedFriend;
  onExit: (keepConnection?: boolean) => void;
  onSkip: () => void;
  initialMessages?: ChatMessage[];
  savedSessionId?: string;
  /** True when the resumed session is already Safe-Zone locked. */
  sessionIsLocked?: boolean;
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
  /** Leave chat and open the coins / upgrade flow on Explore. */
  onOpenCoins?: () => void;
}

function resolveInitialSafeZone(
  sessionIsLocked?: boolean,
  initialMessages?: ChatMessage[],
): boolean {
  if (sessionIsLocked) return true;
  if (initialMessages?.some((m) => m.sender === 'system' && isSafeZoneNotice(m.text))) return true;
  return false;
}

const messageKey = (m: ChatMessage) => m.id;

export default function ChatScreen({
  userProfile, matchedFriend, onExit, onSkip,
  initialMessages, savedSessionId, sessionIsLocked,
  otherUnreadCount = 0,
  onPressUnread,
  inboxBanner,
  onOpenInboxFriend,
  onDismissInboxBanner,
  onOpenCoins,
}: Props) {
  // Block screenshots + screen recording for the whole chat session (incl. media viewers)
  useChatScreenProtection(true);

  const insets = useSafeAreaInsets();
  const roomId = matchedFriend.roomId;
  const isAiChat = matchedFriend.mode === 'ai_test';
  const isResumedSession = !!savedSessionId;
  const sessionId = savedSessionId || sessionIdForFriend(matchedFriend.id, isAiChat);
  const [secondsLeft, setSecondsLeft] = useState(CHAT_SECONDS);
  /** Length of the current timer window: 90s, or 5 min once an extension started (sticky). */
  const [timerTotal, setTimerTotal] = useState(CHAT_SECONDS);
  const [pendingSkip, setPendingSkip] = useState(false);
  const pendingSkipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isSafeZone, setIsSafeZone] = useState(() => resolveInitialSafeZone(sessionIsLocked, initialMessages));
  const [continueState, setContinueState] = useState<ContinueState>('idle');
  const [isEncrypting, setIsEncrypting] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [inputText, setInputText] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showViewOnceModal, setShowViewOnceModal] = useState(false);
  const [activeViewOnceMsg, setActiveViewOnceMsg] = useState<ChatMessage | null>(null);
  const [fullscreenMedia, setFullscreenMedia] = useState<{ uri: string; type: 'image' | 'video' } | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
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
  const [friendProfileVisible, setFriendProfileVisible] = useState(false);
  const [friendProfile, setFriendProfile] = useState<PublicUserProfile | null>(null);
  const [friendProfileLoading, setFriendProfileLoading] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [messagingBlocked, setMessagingBlocked] = useState(false);
  const { mode: appThemeMode } = useAppTheme();
  const { isOnline } = useNetwork();
  const chatTheme = useMemo(() => getChatThemeById(appThemeMode), [appThemeMode]);
  const flushingRef = useRef(false);
  const inFlightSendIdsRef = useRef<Set<string>>(new Set());
  const giftSendingRef = useRef(false);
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
  const ackTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const ACK_TIMEOUT_MS = 12_000;
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (!initialMessages?.length) return roomId ? [] : [];
    if (savedSessionId) return stripSafeZoneNotices(initialMessages);
    return dedupeSafeZoneNotices(initialMessages);
  });
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const isSafeZoneRef = useRef(isSafeZone);
  isSafeZoneRef.current = isSafeZone;
  const scrollRef = useRef<FlatList<ChatMessage>>(null);

  const showDialog = useCallback((
    title: string,
    message: string,
    variant: AppDialogConfig['variant'] = 'info',
    onConfirm?: () => void,
    options?: {
      confirmLabel?: string;
      cancelLabel?: string;
      onCancel?: () => void;
    },
  ) => {
    setDialog({
      visible: true, title, message, variant,
      confirmLabel: options?.confirmLabel,
      cancelLabel: options?.cancelLabel,
      onConfirm: () => { setDialog((d) => ({ ...d, visible: false })); onConfirm?.(); },
      onCancel: () => {
        setDialog((d) => ({ ...d, visible: false }));
        options?.onCancel?.();
      },
    });
  }, []);

  const onScreenshotAlert = useCallback(() => {
    setErrorMessage('Screenshots are blocked in chat for privacy.');
    setTimeout(() => setErrorMessage(''), 4000);
  }, []);
  useChatScreenshotAlert(onScreenshotAlert);

  useEffect(() => {
    extensionCountRef.current = extensionCount;
    inExtensionRef.current = extensionCount > 0 || secondsLeft > CHAT_SECONDS;
    if (secondsLeft > CHAT_SECONDS) setTimerTotal(EXTENSION_SECONDS);
  }, [extensionCount, secondsLeft]);

  const keyboardOpen = keyboardHeight > 0;
  const displayName = matchedFriend.name || matchedFriend.displayId || userProfile.fullName;
  const talkieId = matchedFriend.displayId || undefined;
  const friendName = displayName;

  const clearAckTimeout = useCallback((tempId: string) => {
    const t = ackTimeoutsRef.current.get(tempId);
    if (t) {
      clearTimeout(t);
      ackTimeoutsRef.current.delete(tempId);
    }
  }, []);

  const markMessageFailed = useCallback((tempId: string, notice?: string) => {
    clearAckTimeout(tempId);
    inFlightSendIdsRef.current.delete(tempId);
    setMessages((prev) => prev.map((m) => (
      (m.id === tempId || m.clientTempId === tempId) && m.status === 'pending'
        ? { ...m, status: 'failed' as const }
        : m
    )));
    if (notice) {
      setErrorMessage(notice);
      setTimeout(() => setErrorMessage(''), 4500);
    }
  }, [clearAckTimeout]);

  const scheduleAckTimeout = useCallback((tempId: string) => {
    clearAckTimeout(tempId);
    inFlightSendIdsRef.current.add(tempId);
    const t = setTimeout(() => {
      markMessageFailed(tempId, 'Message not delivered. Tap to retry.');
    }, ACK_TIMEOUT_MS);
    ackTimeoutsRef.current.set(tempId, t);
  }, [clearAckTimeout, markMessageFailed]);

  /** Only persist after both continue (Safe Zone). Opening a chat must not bump list order. */
  const persistSession = useCallback(async () => {
    if (!isSafeZoneRef.current) return;
    const durable = messagesRef.current;
    const conversation = durable.filter(
      (m) => m.sender === 'user' || m.sender === 'matched',
    );
    if (conversation.length === 0) return;
    const lastMessageAt = firstValidIso(
      lastMessageAtFromMessages(conversation),
      conversation[conversation.length - 1]?.createdAt,
    );
    const cleaned = savedSessionId
      ? stripSafeZoneNotices(dedupeSafeZoneNotices(durable))
      : dedupeSafeZoneNotices(durable);
    await saveChatSession({
      id: sessionId,
      friendId: matchedFriend.id,
      friendName: matchedFriend.name,
      friendGender: matchedFriend.gender,
      friendAge: matchedFriend.age,
      interests: matchedFriend.interests,
      messages: cleaned,
      savedAt: new Date().toISOString(),
      lastMessageAt,
      roomId: matchedFriend.roomId,
      isAiChat,
      isLocked: true,
    });
  }, [sessionId, matchedFriend, isAiChat, savedSessionId]);

  /** Drop ephemeral chats that never reached Safe Zone. */
  const discardEphemeralSession = useCallback(async () => {
    if (isSafeZoneRef.current) return;
    await deleteChatSession(sessionId, matchedFriend.id).catch(() => {});
  }, [sessionId, matchedFriend.id]);

  const endChatSession = useCallback((reason: string, autoLeave = false) => {
    if (sessionEndHandledRef.current) return;
    sessionEndHandledRef.current = true;
    // Chat is ending anyway — drop a pending Undo-skip so onSkip isn't called twice.
    if (pendingSkipTimerRef.current) {
      clearTimeout(pendingSkipTimerRef.current);
      pendingSkipTimerRef.current = null;
    }
    setPendingSkip(false);
    void discardEphemeralSession();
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
  }, [onSkip, showDialog, discardEphemeralSession]);

  const handleExit = useCallback(async () => {
    if (isSafeZoneRef.current) await persistSession();
    else await discardEphemeralSession();
    const keepConnection = isSafeZoneRef.current && !!roomId && !isAiChat;
    onExit(keepConnection);
  }, [persistSession, discardEphemeralSession, onExit, roomId, isAiChat]);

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
    const flushPendingSends = () => {
      if (!mounted || flushingRef.current || isAiChat) return;
      const queued = messagesRef.current.filter((m) => {
        if (m.sender !== 'user' || (m.type && m.type !== 'text')) return false;
        if (m.status !== 'pending' && m.status !== 'failed') return false;
        const tempId = m.clientTempId || m.id;
        // Skip messages already waiting on an in-flight emit / ack
        if (m.status === 'pending' && inFlightSendIdsRef.current.has(tempId)) return false;
        return true;
      });
      if (queued.length === 0) return;
      flushingRef.current = true;
      // Re-queue as pending (WhatsApp-style) then emit
      setMessages((prev) => prev.map((m) => (
        queued.some((q) => q.id === m.id)
          ? { ...m, status: 'pending' as const, clientTempId: m.clientTempId || m.id }
          : m
      )));
      for (const m of queued) {
        const tempId = m.clientTempId || m.id;
        if (inFlightSendIdsRef.current.has(tempId)) continue;
        clearAckTimeout(tempId);
        const sent = sendSocketMessage(
          roomId,
          m.text,
          undefined,
          m.replyTo
            ? { id: m.replyTo.id, text: m.replyTo.text, sender: m.replyTo.sender }
            : undefined,
          tempId,
        );
        if (sent) scheduleAckTimeout(tempId);
      }
      flushingRef.current = false;
    };
    const rejoin = () => {
      if (!mounted) return;
      joinRoom(roomId);
      flushPendingSends();
    };
    const onDisconnectSoft = () => {
      // Keep bubbles pending (WhatsApp-style); clear ack timers so we don't mark failed
      for (const [id, t] of ackTimeoutsRef.current) {
        clearTimeout(t);
        ackTimeoutsRef.current.delete(id);
      }
    };
    connectSocket().then(rejoin).catch(() => {});
    // After offline → online, re-join + auto-send queued messages
    onSocket('connect', rejoin);
    onSocket('disconnect', onDisconnectSoft);

    const onTimer = (data: { secondsLeft: number }) => {
      if (isSafeZoneRef.current) return;
      const secs = Math.max(0, data.secondsLeft);
      // Local +5min extensions are client-only (no server extend API).
      // Don't let base-window ticks shrink an active extension, but still
      // adopt a higher server value if the room was re-synced.
      if (inExtensionRef.current || extensionCountRef.current > 0) {
        setSecondsLeft((prev) => (secs > prev ? secs : prev));
        return;
      }
      const capped = Math.min(CHAT_SECONDS, secs);
      setSecondsLeft((prev) => (prev > CHAT_SECONDS ? prev : Math.min(prev, capped)));
    };
    const onNewMsg = (msg: ChatMessage & { roomId?: string }) => {
      // Ignore messages belonging to another room (handled as inbox unread in App)
      if (msg.roomId && roomId && msg.roomId !== roomId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        // Peer extension ping — show as system notice + adopt local +5 (no server extend API)
        if (isExtensionNoticeText(msg.text)) {
          timerEndedRef.current = false;
          setShowExtensionPrompt(false);
          setSecondsLeft((s) => Math.max(s, EXTENSION_SECONDS));
          if (prev.some((m) => m.sender === 'system' && isExtensionNoticeText(m.text))) {
            return prev;
          }
          return [...prev, {
            ...msg,
            sender: 'system' as const,
            text: EXTENSION_NOTICE,
            createdAt: msg.createdAt || new Date().toISOString(),
          }];
        }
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
        const map = new Map<string, ChatMessage>();
        for (const m of prev) {
          if (m?.id) map.set(m.id, m);
        }
        for (const m of data.messages) {
          if (!m?.id) continue;
          const old = map.get(m.id);
          if (!old) {
            map.set(m.id, m);
            continue;
          }
          map.set(m.id, {
            ...old,
            ...m,
            status:
              m.status === 'seen' || old.status === 'seen'
                ? 'seen'
                : (m.status || old.status),
          });
        }
        return Array.from(map.values()).sort(compareChatMessagesByTime);
      });
      if (!isAiChat) {
        const peerIds = data.messages.filter((m) => m.sender === 'matched').map((m) => m.id);
        if (peerIds.length) markMessagesSeen(roomId, peerIds);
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
      isSafeZoneRef.current = true;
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
    const onError = (data: { error?: string; clientTempId?: string }) => {
      if (data.clientTempId) {
        markMessageFailed(data.clientTempId, toUserMessage(data.error, USER_ERROR.generic));
        return;
      }
      if (!data.error) return;
      // No temp id — fail newest pending text message if any
      const pending = [...messagesRef.current].reverse().find(
        (m) => m.sender === 'user' && m.status === 'pending' && (!m.type || m.type === 'text'),
      );
      if (pending) {
        markMessageFailed(pending.clientTempId || pending.id, toUserMessage(data.error, USER_ERROR.generic));
        return;
      }
      setErrorMessage(toUserMessage(data.error, USER_ERROR.generic));
      setTimeout(() => setErrorMessage(''), 4500);
    };
    const onAck = (msg: ChatMessage & { clientTempId?: string; roomId?: string }) => {
      if (msg.roomId && roomId && msg.roomId !== roomId) return;
      const tempId = msg.clientTempId;
      if (tempId) {
        clearAckTimeout(tempId);
        inFlightSendIdsRef.current.delete(tempId);
      }
      // Extension pings are already shown as a local system notice — don't add a user bubble
      if (isExtensionNoticeText(msg.text)) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) {
          return prev.filter((m) => !(tempId && (m.id === tempId || m.clientTempId === tempId) && m.id !== msg.id));
        }
        if (tempId) {
          const idx = prev.findIndex((m) => m.id === tempId || m.clientTempId === tempId);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = {
              ...msg,
              sender: 'user',
              status: msg.status === 'seen' ? 'seen' : 'sent',
              clientTempId: tempId,
            };
            return next;
          }
        }
        return [...prev, { ...msg, sender: 'user', status: msg.status === 'seen' ? 'seen' : 'sent' }];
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
      offSocket('connect', rejoin);
      offSocket('disconnect', onDisconnectSoft);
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
  }, [roomId, onSkip, isResumedSession, isAiChat, matchedFriend.id, persistSession, endChatSession, clearAckTimeout, scheduleAckTimeout]);

  useEffect(() => {
    if (messages.length === 0 || !isSafeZone) return;
    const timer = setTimeout(() => { void persistSession(); }, 500);
    return () => clearTimeout(timer);
  }, [messages, persistSession, isSafeZone]);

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

  useEffect(() => () => {
    ackTimeoutsRef.current.forEach((t) => clearTimeout(t));
    ackTimeoutsRef.current.clear();
    if (isSafeZoneRef.current) void persistSession();
    else void discardEphemeralSession();
  }, [persistSession, discardEphemeralSession]);

  useEffect(() => { scrollToEnd(); }, [messages, isEncrypting, peerTyping, keyboardHeight, scrollToEnd]);

  useEffect(() => {
    if (isAiChat && messages.length === 0 && !initialMessages?.length) {
      const now = new Date();
      setMessages([{
        id: 'msg-welcome', sender: 'matched',
        text: `Hey! 👋 Main ${friendName} — kya chal raha hai?`,
        timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAt: now.toISOString(),
      }]);
    }
  }, [isAiChat, initialMessages, messages.length, friendName]);

  const clearSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  };

  const handleOpenViewOnce = useCallback((msg: ChatMessage) => {
    if (msg.viewOnceState === 'viewed' || msg.readAt || msg.text === 'VIEW ONCE') return;
    // Open only — mark viewed / notify peer when the modal closes after viewing
    setActiveViewOnceMsg(msg);
    setShowViewOnceModal(true);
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
    const openedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setShowViewOnceModal(false);
    setActiveViewOnceMsg(null);
    emitSocket('view_once_opened', { messageId: msgId });
    setMessages((prev) => prev.map((m) => (
      m.id === msgId
        ? { ...m, viewOnceState: 'viewed' as const, text: 'VIEW ONCE', readAt: openedAt }
        : m
    )));
  }, [activeViewOnceMsg]);

  const closeMenus = () => {
    setShowMenu(false);
    setShowPlusMenu(false);
  };

  const handleExtensionNo = useCallback(() => {
    setShowExtensionPrompt(false);
    if (roomId) sendDecision(roomId, 'skip');
    onSkip();
  }, [roomId, onSkip]);

  useEffect(() => {
    const onBackPress = () => {
      if (showExtensionPrompt) {
        handleExtensionNo();
        return true;
      }
      if (showReportModal) {
        if (!reportSubmitting) setShowReportModal(false);
        return true;
      }
      if (friendProfileVisible) {
        setFriendProfileVisible(false);
        return true;
      }
      if (fullscreenMedia) {
        setFullscreenMedia(null);
        return true;
      }
      if (showMessageInfo) {
        setShowMessageInfo(false);
        return true;
      }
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
      void handleExit();
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [
    showExtensionPrompt,
    showReportModal,
    reportSubmitting,
    friendProfileVisible,
    fullscreenMedia,
    showMessageInfo,
    showDeleteOverlay,
    showViewOnceModal,
    showPhotoPreview,
    showCameraModal,
    showGiftModal,
    showMenu,
    showPlusMenu,
    selectionMode,
    closeViewOnceModal,
    handleExtensionNo,
    handleExit,
  ]);

  const handleMessageLongPress = useCallback((id: string) => {
    setSelectionMode(true);
    setSelectedIds(new Set([id]));
  }, []);

  const handleMessagePress = useCallback((id: string) => {
    if (!selectionMode) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      if (next.size === 0) setSelectionMode(false);
      return next;
    });
  }, [selectionMode]);

  const handleExtensionYes = () => {
    setShowExtensionPrompt(false);
    timerEndedRef.current = false;
    setExtensionCount((c) => c + 1);
    setSecondsLeft(EXTENSION_SECONDS);
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [...prev, {
      id: `msg-sys-ext-${Date.now()}`, sender: 'system',
      text: EXTENSION_NOTICE,
      timestamp: timeStr,
      createdAt: new Date().toISOString(),
    }]);
    // No server extend API — surface a peer-visible message so the other side knows.
    if (roomId && !isAiChat) {
      sendSocketMessage(roomId, EXTENSION_NOTICE);
    }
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

    // Photos are downscaled before base64 so low-RAM phones don't hold a 12 MP bitmap.
    const result = await shrinkPickedImages(await ImagePicker.launchCameraAsync({
      mediaTypes: ['images', 'videos'],
      allowsEditing: false,
      quality: 0.9,
      base64: false,
      videoMaxDuration: 30,
    }), { base64: true, quality: 0.7 });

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
      const msg = toUserMessage(e, 'This media cannot be sent.');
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
        // Keep preview — user can buy coins and retry without retaking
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
        status: 'sent',
      }]);
      setShowPhotoPreview(false);
      setPendingMediaUri(null);
      setPendingViewOnce(false);
    } catch (e: unknown) {
      // Keep pendingMediaUri so user can tap Send again without retaking
      const msg = toUserMessage(e, 'Please try again.');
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

  const canDeleteSelectedForEveryone = useMemo(() => {
    if (selectedIds.size === 0) return false;
    return [...selectedIds].every((id) => {
      const msg = messages.find((m) => m.id === id);
      return !!msg && msg.sender === 'user';
    });
  }, [selectedIds, messages]);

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
    const targets = scope === 'everyone'
      ? idsToDelete.filter((id) => messages.find((m) => m.id === id)?.sender === 'user')
      : idsToDelete;
    if (targets.length === 0) {
      clearSelection();
      return;
    }
    targets.forEach((id) => { if (roomId) deleteSocketMessage(id, scope); });
    setMessages((prev) => prev.filter((m) => !targets.includes(m.id)));
    clearSelection();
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

  const dispatchTextSend = useCallback((
    tempId: string,
    text: string,
    reply?: ChatMessage['replyTo'],
  ) => {
    if (!roomId || isAiChat) return;
    if (!isSocketConnected()) {
      // Stay pending — OfflineBanner shows; auto-send on reconnect
      return;
    }
    const sent = sendSocketMessage(
      roomId,
      text,
      undefined,
      reply
        ? { id: reply.id, text: reply.text, sender: reply.sender as 'user' | 'matched' }
        : undefined,
      tempId,
    );
    if (!sent) return;
    scheduleAckTimeout(tempId);
  }, [roomId, isAiChat, scheduleAckTimeout]);

  const retryFailedMessage = useCallback(async (message: ChatMessage) => {
    if (message.sender !== 'user' || (message.status !== 'failed' && message.status !== 'pending')) return;
    if (messagingBlocked) {
      setErrorMessage(blockedByMe
        ? 'You blocked this user. Unblock to message again.'
        : 'Messaging is unavailable with this user.');
      return;
    }
    if (!roomId || isAiChat) return;

    const tempId = message.clientTempId || message.id;
    setMessages((prev) => prev.map((m) => (
      m.id === message.id
        ? { ...m, status: 'pending' as const, clientTempId: tempId }
        : m
    )));

    if (!isOnline || !isSocketConnected()) {
      // Keep pending until network returns
      return;
    }

    try {
      await connectSocket();
      if (roomId) joinRoom(roomId);
    } catch {
      return;
    }
    dispatchTextSend(tempId, message.text, message.replyTo);
  }, [messagingBlocked, blockedByMe, roomId, isAiChat, isOnline, dispatchTextSend]);

  const handleBubblePress = useCallback((msg: ChatMessage) => {
    if (msg.status === 'failed') {
      void retryFailedMessage(msg);
      return;
    }
    handleMessagePress(msg.id);
  }, [retryFailedMessage, handleMessagePress]);

  const handleBubbleRetry = useCallback((msg: ChatMessage) => {
    void retryFailedMessage(msg);
  }, [retryFailedMessage]);

  const renderMessage = useCallback(({ item }: { item: ChatMessage }) => (
    <MessageBubble
      message={item}
      theme={chatTheme}
      isSelected={selectedIds.has(item.id)}
      selectionMode={selectionMode}
      onOpenViewOnce={handleOpenViewOnce}
      onOpenMedia={handleOpenMedia}
      onLongPress={handleMessageLongPress}
      onPress={handleBubblePress}
      onRetry={handleBubbleRetry}
    />
  ), [
    chatTheme, selectedIds, selectionMode, handleOpenViewOnce, handleOpenMedia,
    handleMessageLongPress, handleBubblePress, handleBubbleRetry,
  ]);

  // When device comes back online — reconnect; socket "connect" handler flushes pending
  useEffect(() => {
    if (!isOnline || !roomId || isAiChat) return;
    connectSocket().catch(() => {});
  }, [isOnline, roomId, isAiChat]);

  const handleSendMessage = async () => {
    if (!inputText.trim() || isEncrypting) return;
    if (messagingBlocked) {
      setErrorMessage(blockedByMe
        ? 'You blocked this user. Unblock to message again.'
        : 'Messaging is unavailable with this user.');
      return;
    }
    if (looksLikePhoneNumber(inputText)) {
      setErrorMessage('Phone numbers are not allowed for your safety.');
      setTimeout(() => setErrorMessage(''), 4500);
      return;
    }
    const userMsgText = inputText;
    const activeReply = replyTo;
    hapticLight();
    setInputText('');
    setErrorMessage('');
    setShowPlusMenu(false);
    setReplyTo(null);
    stopTyping();

    if (roomId && !isAiChat) {
      const tempId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const pendingMsg: ChatMessage = {
        id: tempId,
        clientTempId: tempId,
        sender: 'user',
        text: userMsgText,
        timestamp: timeStr,
        status: 'pending',
        createdAt: new Date().toISOString(),
        replyTo: activeReply
          ? { id: activeReply.id, text: activeReply.text, sender: activeReply.sender as 'user' | 'matched' }
          : undefined,
      };
      setMessages((prev) => [...prev, pendingMsg]);
      // Offline: leave pending (banner already shows). Online: send now.
      if (isOnline && !isSocketConnected()) {
        try {
          await connectSocket();
          if (roomId) joinRoom(roomId);
        } catch {
          return;
        }
      }
      dispatchTextSend(
        tempId,
        userMsgText,
        activeReply
          ? { id: activeReply.id, text: activeReply.text, sender: activeReply.sender as 'user' | 'matched' }
          : undefined,
      );
      return;
    }

    if (isAiChat) {
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const userMsg: ChatMessage = {
        id: `msg-user-${Date.now()}`, sender: 'user', text: userMsgText, timestamp: timeStr,
        status: 'sent',
        createdAt: now.toISOString(),
        replyTo: activeReply
          ? { id: activeReply.id, text: activeReply.text, sender: activeReply.sender as 'user' | 'matched' }
          : undefined,
      };
      const updated = [...messages, userMsg];
      setMessages(updated);
      setIsEncrypting(true);
      const replyText = await fetchChatReply(
        updated,
        friendName,
        matchedFriend.interests,
        matchedFriend.gender,
      );
      const replyAt = new Date();
      setMessages((prev) => [...prev, {
        id: `msg-matched-${Date.now()}`,
        sender: 'matched',
        text: replyText,
        timestamp: replyAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        createdAt: replyAt.toISOString(),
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
    isSafeZoneRef.current = true;
    setIsSafeZone(true);
    setMessages((prev) => {
      if (prev.some((m) => m.sender === 'system' && isSafeZoneNotice(m.text))) return prev;
      return [...prev, {
        id: `msg-sys-${Date.now()}`, sender: 'system',
        text: '🔒 Safe Zone — you both agreed to keep chatting. Timer paused.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }];
    });
    void persistSession();
  };

  /** Leave immediately (report/block flows, or when the Undo window expires). */
  const handleSkip = () => {
    if (pendingSkipTimerRef.current) {
      clearTimeout(pendingSkipTimerRef.current);
      pendingSkipTimerRef.current = null;
    }
    if (roomId) sendDecision(roomId, 'skip');
    void discardEphemeralSession();
    onSkip();
  };
  const handleSkipRef = useRef(handleSkip);
  handleSkipRef.current = handleSkip;

  /** Skip button: give the user 3s to undo before the decision reaches the server. */
  const requestSkip = () => {
    if (pendingSkipTimerRef.current) return;
    hapticLight();
    setPendingSkip(true);
    pendingSkipTimerRef.current = setTimeout(() => {
      pendingSkipTimerRef.current = null;
      handleSkipRef.current();
    }, SKIP_UNDO_MS);
  };

  const undoSkip = () => {
    if (pendingSkipTimerRef.current) {
      clearTimeout(pendingSkipTimerRef.current);
      pendingSkipTimerRef.current = null;
    }
    setPendingSkip(false);
  };

  // Timer ran out during the Undo window → the user already chose to leave,
  // so skip now instead of showing the extension prompt.
  useEffect(() => {
    if (pendingSkip && showExtensionPrompt) handleSkipRef.current();
  }, [pendingSkip, showExtensionPrompt]);

  // Both sides agreed (Safe Zone) during the Undo window → the timer bar is
  // gone, so drop the pending skip; the user can still leave with Back.
  useEffect(() => {
    if (isSafeZone && pendingSkipTimerRef.current) {
      clearTimeout(pendingSkipTimerRef.current);
      pendingSkipTimerRef.current = null;
      setPendingSkip(false);
    }
  }, [isSafeZone]);

  // Never leave a stray skip timer behind if the screen unmounts (back, peer left, ...).
  useEffect(() => () => {
    if (pendingSkipTimerRef.current) clearTimeout(pendingSkipTimerRef.current);
  }, []);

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
    if (!roomId || giftSendingRef.current) return;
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
    giftSendingRef.current = true;
    const ok = sendGift(roomId, amount);
    if (!ok) {
      giftSendingRef.current = false;
      showDialog('Gift failed', 'Could not send gift. Check your connection and try again.', 'error');
      return;
    }
    setShowGiftModal(false);
    setShowPlusMenu(false);
    setTimeout(() => { giftSendingRef.current = false; }, 1200);
  };

  const sendSpecialMessage = (prefix: string, payload: string) => {
    if (prefix === '[GIFT]') return;
    if (messagingBlocked) {
      setErrorMessage(blockedByMe
        ? 'You blocked this user. Unblock to message again.'
        : 'Messaging is unavailable with this user.');
      return;
    }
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

  const openReportModal = () => {
    setShowMenu(false);
    setShowReportModal(true);
  };

  const submitReportWithReason = async (reasonId: ReportReasonId, reasonLabel: string) => {
    if (reportSubmitting) return;
    setReportSubmitting(true);
    try {
      if (matchedFriend.id && matchedFriend.chatId) {
        await reportUser(matchedFriend.id, matchedFriend.chatId, reasonLabel);
      } else if (matchedFriend.id) {
        await reportUser(matchedFriend.id, '', reasonLabel);
      }
      setShowReportModal(false);
      showDialog(
        'Reported',
        `Thanks — report sent for “${reasonLabel}”. Leave this chat?`,
        'success',
        () => handleSkip(),
        { confirmLabel: 'Leave', cancelLabel: 'Stay' },
      );
    } catch (err) {
      showDialog('Could not report', toUserMessage(err, 'Please try again.'), 'error');
    } finally {
      setReportSubmitting(false);
    }
  };

  const performBlock = () => {
    if (!matchedFriend.id || isAiChat) {
      showDialog('Blocked', `${friendName} has been blocked.`, 'info');
      handleSkip();
      return;
    }
    void (async () => {
      try {
        await blockUser(matchedFriend.id);
        setBlockedByMe(true);
        setMessagingBlocked(true);
        showDialog(
          'Blocked',
          `${friendName} has been blocked. Open Chats anytime to unblock them.`,
          'info',
          () => handleSkip(),
        );
      } catch (e: unknown) {
        setBlockedByMe(false);
        setMessagingBlocked(false);
        showDialog('Block failed', toUserMessage(e, 'Please try again.'), 'error');
      }
    })();
  };

  const handleBlock = () => {
    showDialog(
      'Block user?',
      `${friendName} won’t be able to message you. You can unblock later from Chats.`,
      'info',
      () => performBlock(),
      { confirmLabel: 'Block', cancelLabel: 'Cancel' },
    );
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
      showDialog('Unblock failed', toUserMessage(e, 'Please try again.'), 'error');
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

    // Instant open with local data, then hydrate from network
    setFriendProfile(fallback);
    setFriendProfileVisible(true);

    if (isAiChat) return;

    setFriendProfileLoading(true);
    try {
      const profile = await fetchPublicProfile(matchedFriend.id);
      setPeerVerified(!!profile.isVerified);
      if (profile.avatarUri) setPeerAvatarUri(profile.avatarUri);
      setFriendProfile(profile);
    } catch {
      // keep fallback
    } finally {
      setFriendProfileLoading(false);
    }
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
      showDialog('Not yet', toUserMessage(e, 'Could not claim bonus'), 'error');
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
          friendName={displayName}
          peerId={matchedFriend.id}
          talkieId={talkieId}
          avatarUri={peerAvatarUri || matchedFriend.avatarUri}
          secondsLeft={secondsLeft}
          totalSeconds={timerTotal}
          isSafeZone={isSafeZone}
          showMenu={showMenu}
          theme={chatTheme}
          isVerified={peerVerified}
          peerOnline={isAiChat ? true : peerOnline}
          isAi={isAiChat}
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
        onReport={openReportModal}
        onBlock={handleBlock}
        onUnblock={() => { void handleUnblock(); }}
        isBlockedByMe={blockedByMe}
      />

      <ReportReasonModal
        visible={showReportModal}
        friendName={friendName}
        submitting={reportSubmitting}
        onCancel={() => {
          if (!reportSubmitting) setShowReportModal(false);
        }}
        onSubmit={(id, label) => { void submitReportWithReason(id, label); }}
      />

      <Pressable style={styles.messagesWrap} onPress={closeMenus}>
        {/* Virtualised list: long friend chats stay smooth on 2-3 GB RAM phones. */}
        <FlatList
          ref={scrollRef}
          data={messages}
          keyExtractor={messageKey}
          renderItem={renderMessage}
          extraData={selectedIds}
          style={[styles.messages, { backgroundColor: chatTheme.bg }]}
          contentContainerStyle={styles.messagesContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onContentSizeChange={scrollToEnd}
          initialNumToRender={20}
          maxToRenderPerBatch={10}
          windowSize={11}
          ListFooterComponent={(isEncrypting || peerTyping) ? (
            <View style={[styles.typing, { backgroundColor: chatTheme.peerBubble, borderColor: chatTheme.border }]}>
              <View style={styles.typingDots}>
                <View style={styles.dot} />
                <View style={[styles.dot, styles.dotMid]} />
                <View style={[styles.dot, styles.dotLast]} />
              </View>
            </View>
          ) : null}
        />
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
        {!isSafeZone && (pendingSkip ? (
          <SkipUndoSnackbar
            durationMs={SKIP_UNDO_MS}
            theme={chatTheme}
            compact={keyboardOpen}
            onUndo={undoSkip}
          />
        ) : (
          <ActionControlBar
            isSafeZone={isSafeZone}
            continueState={continueState}
            theme={chatTheme}
            compact={keyboardOpen}
            onSkip={requestSkip}
            onAgree={handleAgreeContinue}
          />
        ))}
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
          if (onOpenCoins) {
            onOpenCoins();
            return;
          }
          showDialog(
            'Get coins',
            'Leave chat to open the coin shop?',
            'info',
            () => { void handleExit(); },
            { confirmLabel: 'Leave', cancelLabel: 'Stay' },
          );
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
        canDeleteForEveryone={canDeleteSelectedForEveryone}
        onClose={() => setShowDeleteOverlay(false)}
        onDeleteForMe={() => runDelete('me')}
        onDeleteForEveryone={() => runDelete('everyone')}
      />

      <FriendProfileModal
        visible={friendProfileVisible}
        profile={friendProfile}
        loading={friendProfileLoading}
        peerOnline={isAiChat ? true : peerOnline}
        theme={chatTheme}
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
  inboxBannerName: { color: '#fff', fontSize: fontSizes.sm, fontWeight: '800' },
  inboxBannerPreview: { color: '#94a3b8', fontSize: fontSizes.xs, marginTop: 2 },
  inboxBannerBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inboxBannerBadgeText: { color: '#fff', fontSize: fontSizes.xs, fontWeight: '800' },
  inboxBannerClose: { padding: 4 },
  inboxBannerCloseText: { color: '#94a3b8', fontSize: fontSizes.sm, fontWeight: '700' },
});
