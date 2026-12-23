import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

import {
  View,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Modal,
  Switch,
  StyleSheet,
  Share,
  Animated,
  Easing,
  Pressable,
  Image,
  BackHandler,
  Linking,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Text, TextInput } from './ui/AppText';
import { strings, genderLabel } from '../i18n/strings';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as ImagePicker from 'expo-image-picker';
import { launchGallerySafely, launchCameraSafely } from '../utils/pickImage';

import { LinearGradient } from 'expo-linear-gradient';
import { GradientAvatar } from './ui/GradientAvatar';

import {

  Menu, Compass, User, MessageSquare, LogOut,

  X, ShieldCheck, KeyRound, Shield, Sparkles, Bell, HelpCircle,

  Settings, Star, Info, Share2, Trash2, ChevronRight, Edit3, FileText, Mail, UserCheck,

  Sun, Moon, Lock, EyeOff, VenetianMask,

} from 'lucide-react-native';

import { AppScreen, UserProfile, SavedChatSession, ExploreIntent } from '../types';

import { spacing, radius, typography, shadows, cardShadow, type AppColorPalette, fontSizes, MAX_FONT_SCALE_TIGHT } from '../theme';
import { BUTTON_GRADIENT } from '../theme/buttons';

import { useAppTheme } from '../context/ThemeContext';

import { getGenderSuffix } from '../utils/matchUtils';

import GradientButton from './ui/GradientButton';
import ExploreBannerAd from './ui/ExploreBannerAd';
import AppBrandLogo from './ui/AppBrandLogo';
import InterestScrollBox from './ui/InterestScrollBox';
import InterestEditScrollBox from './ui/InterestEditScrollBox';
import SwipeToDeleteRow from './ui/SwipeToDeleteRow';
import AppNotice from './ui/AppNotice';
import { ChatListSkeleton, ProfileSkeleton } from './ui/Skeleton';
import AppDialog, { AppDialogConfig } from './ui/AppDialog';
import { showAppDialog } from '../services/dialogService';

import CoinsScreen from './CoinsScreen';

import { getCoinWallet, getDailyRewardStatus, claimDailyReward, DailyRewardStatus } from '../services/coinsApi';

import {
  getChatHistory,
  clearAllChatHistory,
  deleteChatSession,
  formatChatListDate,
  lastMessageAtFromMessages,
} from '../services/chatHistoryService';
import { getUsersOnlineStatus, lookupTalkieId, ID_SEARCH_COST, type LookupUserResult } from '../services/matchApi';
import { fetchBlockedUserIds, unblockUser } from '../services/socketService';
import { getLocalProfile, syncLocalProfileFromServer, saveLocalProfile, clearLocalProfile } from '../services/profileStorage';
import { fetchMe, updateProfile, deleteAccount } from '../services/authApi';
import { getNotificationsEnabled, setNotificationsEnabled } from '../services/notificationService';
import {
  SUPPORT_MAILTO, SUPPORT_EMAIL, APP_VERSION,
} from '../constants/links';
import { openPrivacyPolicy, openTermsOfService } from '../services/legalLinks';
import { getAppDownloadUrl, resolveApiBaseUrl } from '../config';
import { recordDailyStreak, streakMessage } from '../services/streakService';
import { INTEREST_OPTIONS } from '../utils/chatConstants';
import { validateProfileImage } from '../utils/mediaValidation';
import { sanitizeTalkieIdInput, validateTalkieId } from '../utils/talkieIdPolicy';
import { toUserMessage } from '../utils/userFacingError';
import VerificationSection from './VerificationSection';
import ChatRequestsList from './ChatRequestsList';
import ChangePasswordModal from './ChangePasswordModal';



interface Props {

  userProfile: UserProfile;

  onlineCount?: number;

  unreadMap?: Record<string, number>;

  onStartSearching: () => void;

  onNavigate: (s: AppScreen) => void;

  onResumeChat: (session: SavedChatSession) => void;

  onChatDeleted?: (friendId: string) => void;

  /** Open chat with a user found via Talkie ID search */
  onOpenPeerChat?: (peerId: string) => void;

  onProfileUpdate?: (profile: UserProfile) => void;

  intent?: ExploreIntent | null;

  onIntentConsumed?: () => void;

}



type Tab = 'explore' | 'profile' | 'chats';



const SIDEBAR_WIDTH = 300;




function chatLastPreview(lastMsg?: { text?: string; type?: string; mediaType?: string }): string {
  if (!lastMsg) return 'No messages';
  const kind = lastMsg.type === 'view-once'
    ? lastMsg.mediaType
    : (lastMsg.type && lastMsg.type !== 'text' ? lastMsg.type : lastMsg.mediaType);
  if (kind === 'image') return 'Photo';
  if (kind === 'video') return 'Video';
  if (kind === 'audio') return 'Audio';
  const text = lastMsg.text?.trim();
  return text ? text.slice(0, 60) : 'No messages';
}

const chatSessionKey = (session: SavedChatSession) => session.id;

export default function ExploreScreen({
  userProfile, onlineCount = 0, unreadMap = {}, onStartSearching, onNavigate, onResumeChat,
  onChatDeleted, onOpenPeerChat, onProfileUpdate, intent, onIntentConsumed,
}: Props) {

  const insets = useSafeAreaInsets();
  const { colors, mode, setMode, isDark } = useAppTheme();
  const cardShadowStyle = cardShadow(isDark);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [activeTab, setActiveTab] = useState<Tab>('explore');

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [coins, setCoins] = useState(userProfile.coinsBalance ?? 0);

  const [hasPurchased, setHasPurchased] = useState(userProfile.hasPurchasedCoins ?? false);

  const [welcomeBonusClaimed, setWelcomeBonusClaimed] = useState(userProfile.welcomeBonusClaimed ?? false);

  const [showCoinsScreen, setShowCoinsScreen] = useState(false);

  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const [showHowItWorks, setShowHowItWorks] = useState(false);

  const [showAbout, setShowAbout] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [editName, setEditName] = useState(userProfile.fullName);
  const [editUserId, setEditUserId] = useState(userProfile.userId || '');
  const [editInterests, setEditInterests] = useState<string[]>(userProfile.interests);
  const [avatarUri, setAvatarUri] = useState<string | undefined>(userProfile.avatarUri);
  const [isVerified, setIsVerified] = useState(userProfile.isVerified ?? false);
  const [verificationStatus, setVerificationStatus] = useState<'pending' | 'approved' | 'rejected' | null>(
    userProfile.verificationStatus ?? (userProfile.isVerified ? 'approved' : null),
  );
  const [savedToast, setSavedToast] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{ message: string; variant: 'success' | 'error' } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [showVerifyScreen, setShowVerifyScreen] = useState(false);
  const [showEditProfileScreen, setShowEditProfileScreen] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig>({ visible: false, title: '', message: '' });

  const showDialog = (
    title: string,
    message: string,
    variant: AppDialogConfig['variant'] = 'info',
  ) => {
    setDialog({
      visible: true, title, message, variant,
      onConfirm: () => setDialog((d) => ({ ...d, visible: false })),
      onCancel: () => setDialog((d) => ({ ...d, visible: false })),
    });
  };

  const resetDeleteAccountForm = () => {
    setDeletePassword('');
    setDeleteConfirmation('');
    setDeletingAccount(false);
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmation.trim().toUpperCase() !== 'DELETE') {
      showDialog('Confirmation required', 'Type DELETE in the confirmation field to permanently delete your account.', 'error');
      return;
    }
    if (!deletePassword) {
      showDialog('Password required', 'Enter your password to confirm account deletion.', 'error');
      return;
    }
    setDeletingAccount(true);
    try {
      await deleteAccount(deletePassword, 'DELETE');
      await clearAllChatHistory().catch(() => {});
      if (userProfile.id) await clearLocalProfile(userProfile.id).catch(() => {});
      setShowDeleteAccountModal(false);
      setShowSettings(false);
      resetDeleteAccountForm();
      onNavigate(AppScreen.WELCOME);
    } catch (e: unknown) {
      const msg = toUserMessage(e, 'Could not delete your account. Please try again.');
      showDialog('Deletion failed', msg, 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  const [notificationsOn, setNotificationsOn] = useState(true);

  useEffect(() => {
    getNotificationsEnabled().then(setNotificationsOn).catch(() => {});
  }, []);

  const handleNotificationsToggle = async (value: boolean) => {
    setNotificationsOn(value); // optimistic
    const active = await setNotificationsEnabled(value);
    if (value && !active) {
      setNotificationsOn(false);
      showDialog(
        'Notifications blocked',
        'Allow notifications for TalkieNest in your phone Settings → Apps → TalkieNest → Notifications.',
        'info',
      );
    }
  };

  const [streak, setStreak] = useState(0);

  const [chatHistory, setChatHistory] = useState<SavedChatSession[]>([]);
  // false until local chat history is read once — shows skeleton rows instead of an empty list
  const [chatsLoaded, setChatsLoaded] = useState(false);
  // true while /me loads on mount — Profile tab shows a skeleton
  const [profileLoading, setProfileLoading] = useState(true);
  const [peerOnlineMap, setPeerOnlineMap] = useState<Record<string, boolean>>({});
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const [talkieSearch, setTalkieSearch] = useState('');
  const [talkieSearching, setTalkieSearching] = useState(false);
  const [talkieResult, setTalkieResult] = useState<LookupUserResult | null>(null);
  const [talkieSearchError, setTalkieSearchError] = useState('');
  const [openingLookup, setOpeningLookup] = useState(false);
  /** After ~2s long-press, show trash on this chat row */
  const [deleteReadyId, setDeleteReadyId] = useState<string | null>(null);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const claimingDailyRef = useRef(false);
  const presenceFetchedAtRef = useRef(0);
  const presenceRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);



  const slideAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;

  const foldAnim = useRef(new Animated.Value(0)).current;

  const backdropAnim = useRef(new Animated.Value(0)).current;



  const userDisplayId = userProfile.userId
    || `${userProfile.fullName}${getGenderSuffix(userProfile.gender)}`;



  const refreshWallet = useCallback(async () => {

    try {

      const wallet = await getCoinWallet();

      setCoins(wallet.balance);

      setHasPurchased(wallet.hasPurchased);

      setWelcomeBonusClaimed(wallet.welcomeBonusClaimed);

    } catch { /* offline */ }

  }, []);



  const refreshChats = useCallback(async (opts?: { forcePresence?: boolean }) => {
    let history: SavedChatSession[];
    try {
      history = await getChatHistory();
    } finally {
      setChatsLoaded(true);
    }
    setChatHistory(history);

    const now = Date.now();
    const presenceFresh = now - presenceFetchedAtRef.current < 30_000;
    if (opts?.forcePresence || !presenceFresh) {
      presenceFetchedAtRef.current = now;
      // One batch request instead of one call per friend (P1-13).
      // Ids that fail are omitted, so prior presence is kept — never forced offline.
      const friendIds = history.filter((s) => !s.isAiChat && s.friendId).map((s) => s.friendId);
      const statusMap = await getUsersOnlineStatus(friendIds).catch(() => ({} as Record<string, boolean>));
      if (Object.keys(statusMap).length > 0) {
        setPeerOnlineMap((prev) => ({ ...prev, ...statusMap }));
      }
    }

    try {
      const ids = await fetchBlockedUserIds();
      setBlockedIds(new Set(ids));
    } catch {
      /* keep previous blocked set */
    }
  }, []);

  const scheduleRefreshChats = useCallback((opts?: { forcePresence?: boolean }) => {
    if (presenceRefreshTimerRef.current) clearTimeout(presenceRefreshTimerRef.current);
    presenceRefreshTimerRef.current = setTimeout(() => {
      presenceRefreshTimerRef.current = null;
      void refreshChats(opts);
    }, 250);
  }, [refreshChats]);

  const handleUnblockFriend = useCallback(async (friendId: string, friendName: string) => {
    try {
      await unblockUser(friendId);
      setBlockedIds((prev) => {
        const next = new Set(prev);
        next.delete(friendId);
        return next;
      });
      showDialog('Unblocked', `${friendName} can message you again, and you can message them.`, 'success');
    } catch (e: unknown) {
      showDialog('Unblock failed', toUserMessage(e, 'Please try again.'), 'error');
    }
  }, [showDialog]);

  const confirmDeleteChat = useCallback((session: SavedChatSession) => {
    setDialog({
      visible: true,
      title: 'Delete chat?',
      message: `Remove chat with ${session.friendName}? You can always start a new chat later.`,
      variant: 'error',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      onCancel: () => setDialog((d) => ({ ...d, visible: false })),
      onConfirm: () => {
        setDialog((d) => ({ ...d, visible: false }));
        void (async () => {
          try {
            // Instant UI update so the row disappears right away
            setChatHistory((prev) => prev.filter(
              (s) => s.id !== session.id
                && !(session.friendId && s.friendId === session.friendId && !s.isAiChat),
            ));
            await deleteChatSession(session.id, session.friendId);
            onChatDeleted?.(session.friendId);
            await refreshChats();
          } catch {
            await refreshChats();
            showDialog('Delete failed', 'Could not delete this chat. Please try again.', 'error');
          }
        })();
      },
    });
  }, [onChatDeleted, refreshChats, showDialog]);

  const handleTalkieSearch = useCallback(async () => {
    const q = talkieSearch.trim();
    setTalkieResult(null);
    setTalkieSearchError('');
    if (q.length < 3) {
      setTalkieSearchError('Enter at least 3 characters of a User ID.');
      return;
    }
    if (coins < ID_SEARCH_COST) {
      setTalkieSearchError(`Need ${ID_SEARCH_COST} coins to search by ID.`);
      showDialog(
        'Not enough coins',
        `Searching by ID costs ${ID_SEARCH_COST} coins. Get more coins to continue.`,
        'info',
      );
      return;
    }
    setTalkieSearching(true);
    try {
      const user = await lookupTalkieId(q);
      setTalkieResult(user);
      if (typeof user.balance === 'number') {
        setCoins(user.balance);
      } else {
        void refreshWallet();
      }
    } catch (e: unknown) {
      const msg = toUserMessage(e, 'User not found.');
      setTalkieSearchError(msg);
      if (/coin/i.test(msg)) {
        void refreshWallet();
      }
    } finally {
      setTalkieSearching(false);
    }
  }, [talkieSearch, coins, showDialog, refreshWallet]);

  const handleOpenLookupChat = useCallback(async () => {
    if (!talkieResult || !onOpenPeerChat) return;
    setOpeningLookup(true);
    try {
      onOpenPeerChat(talkieResult.id);
    } finally {
      setOpeningLookup(false);
    }
  }, [talkieResult, onOpenPeerChat]);



  useEffect(() => {
    if (!intent) return;
    if (intent.tab) setActiveTab(intent.tab);
    if (intent.openCoins) setShowCoinsScreen(true);
    if (intent.verificationMessage) {
      setActiveTab('profile');
      setProfileNotice({
        message: intent.verificationMessage,
        variant: intent.verificationMessage.includes('not approved') ? 'error' : 'success',
      });
      if (!intent.verificationMessage.includes('not approved')) {
        setIsVerified(true);
        setVerificationStatus('approved');
      } else {
        setIsVerified(false);
        setVerificationStatus('rejected');
      }
    }
    onIntentConsumed?.();
  }, [intent, onIntentConsumed]);

  useEffect(() => {
    if (userProfile.isVerified) {
      setIsVerified(true);
      setVerificationStatus('approved');
    } else if (userProfile.verificationStatus) {
      setVerificationStatus(userProfile.verificationStatus);
      setIsVerified(false);
    }
    if (userProfile.avatarUri) setAvatarUri(userProfile.avatarUri);
  }, [userProfile.isVerified, userProfile.verificationStatus, userProfile.avatarUri]);

  useEffect(() => { refreshWallet(); }, [refreshWallet]);

  useEffect(() => { refreshChats(); }, [refreshChats]);

  useEffect(() => {
    let cancelled = false;
    const uid = userProfile.id || userProfile.userId || userProfile.fullName;

    // Never hold the skeleton longer than 3s (slow / offline network) — show cached data instead.
    const skeletonCap = setTimeout(() => setProfileLoading(false), 3000);

    (async () => {
      try {
        try {
          const serverProfile = await fetchMe();
          if (cancelled) return;

          if (!serverProfile) {
            const local = await getLocalProfile(uid);
            if (cancelled) return;
            if (local.avatarUri) setAvatarUri(local.avatarUri);
            setIsVerified(!!local.isVerified);
            setVerificationStatus(local.isVerified ? 'approved' : (local.verificationStatus ?? null));
            if (local.interests?.length) setEditInterests(local.interests);
            return;
          }

          setEditName(serverProfile.fullName);
          if (serverProfile.userId) setEditUserId(serverProfile.userId);
          setEditInterests(serverProfile.interests);
          const local = await getLocalProfile(uid);
          if (cancelled) return;
          // Never clear a saved photo just because /me returned empty
          const resolvedAvatar = serverProfile.avatarUri || local.avatarUri || undefined;
          if (resolvedAvatar) setAvatarUri(resolvedAvatar);
          setIsVerified(serverProfile.isVerified ?? false);
          setVerificationStatus(
            serverProfile.isVerified
              ? 'approved'
              : (serverProfile.verificationStatus ?? null),
          );
          onProfileUpdate?.({ ...serverProfile, avatarUri: resolvedAvatar });

          await syncLocalProfileFromServer(uid, {
            avatarUri: serverProfile.avatarUri,
            interests: serverProfile.interests,
            isVerified: serverProfile.isVerified,
            verificationStatus: serverProfile.verificationStatus ?? null,
          });
        } catch {
          if (cancelled) return;
          const local = await getLocalProfile(uid);
          if (local.avatarUri) setAvatarUri(local.avatarUri);
          setIsVerified(!!local.isVerified);
          setVerificationStatus(local.isVerified ? 'approved' : (local.verificationStatus ?? null));
          if (local.interests?.length) setEditInterests(local.interests);
        }
      } finally {
        clearTimeout(skeletonCap);
        if (!cancelled) setProfileLoading(false);
      }
    })();

    return () => { cancelled = true; clearTimeout(skeletonCap); };
  }, [userProfile.id, userProfile.userId, onProfileUpdate]);

  const [dailyStatus, setDailyStatus] = useState<DailyRewardStatus | null>(null);

  useEffect(() => {
    const uid = userProfile.id || userProfile.userId || userProfile.fullName;
    recordDailyStreak(uid).then((info) => setStreak(info.count));
    getDailyRewardStatus()
      .then((s) => {
        setDailyStatus(s);
        if (s.streak > 0) setStreak(s.streak);
      })
      .catch(() => {});
  }, [userProfile]);

  const handleClaimDaily = async () => {
    if (claimingDailyRef.current) return;
    claimingDailyRef.current = true;
    setClaimingDaily(true);
    try {
      const result = await claimDailyReward();
      setCoins(result.balance);
      setStreak(result.streak);
      setDailyStatus((s) => (s ? { ...s, claimedToday: true, streak: result.streak } : s));
      showDialog(
        'Daily reward!',
        `You earned ${result.reward} coins — day ${result.streak} streak. Come back tomorrow for more!`,
        'success',
      );
    } catch (e: unknown) {
      const msg = toUserMessage(e, 'Could not claim your daily reward. Please try again.');
      showDialog('Daily reward', msg, 'info');
    } finally {
      claimingDailyRef.current = false;
      setClaimingDaily(false);
    }
  };

  const openStreakInfo = () => {
    if (dailyStatus && !dailyStatus.claimedToday) {
      void handleClaimDaily();
      return;
    }
    showDialog('Daily streak', streakMessage(streak), 'info');
  };

  useEffect(() => {
    if (activeTab === 'chats' || activeTab === 'profile') scheduleRefreshChats();
  }, [activeTab, scheduleRefreshChats]);

  useEffect(() => {
    if (activeTab !== 'chats') setDeleteReadyId(null);
  }, [activeTab]);

  useEffect(() => {
    if (!deleteReadyId) return;
    const t = setTimeout(() => setDeleteReadyId(null), 4000);
    return () => clearTimeout(t);
  }, [deleteReadyId]);

  useEffect(() => {
    return () => {
      if (presenceRefreshTimerRef.current) clearTimeout(presenceRefreshTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onBackPress = () => {
      if (showCoinsScreen) {
        setShowCoinsScreen(false);
        return true;
      }
      if (showLogoutModal) {
        setShowLogoutModal(false);
        return true;
      }
      if (showHowItWorks) {
        setShowHowItWorks(false);
        return true;
      }
      if (showAbout) {
        setShowAbout(false);
        return true;
      }
      if (showSettings) {
        if (showDeleteAccountModal) {
          setShowDeleteAccountModal(false);
          resetDeleteAccountForm();
          return true;
        }
        setShowSettings(false);
        return true;
      }
      if (showVerifyScreen) {
        setShowVerifyScreen(false);
        return true;
      }
      if (showEditProfileScreen) {
        if (isEditProfileDirty()) {
          showAppDialog('Discard changes?', 'You have unsaved profile changes.', [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Discard', style: 'destructive', onPress: discardEditProfile },
          ]);
        } else {
          discardEditProfile();
        }
        return true;
      }
      if (isSidebarOpen) {
        closeSidebar();
        return true;
      }
      if (activeTab !== 'explore') {
        setActiveTab('explore');
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [
    showCoinsScreen,
    showLogoutModal,
    showHowItWorks,
    showAbout,
    showSettings,
    showDeleteAccountModal,
    showVerifyScreen,
    showEditProfileScreen,
    isSidebarOpen,
    activeTab,
  ]);



  const openSidebar = () => {

    slideAnim.setValue(-SIDEBAR_WIDTH);

    foldAnim.setValue(0);

    backdropAnim.setValue(0);

    setIsSidebarOpen(true);

    requestAnimationFrame(() => {

      Animated.parallel([

        Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 68, friction: 11 }),

        Animated.timing(foldAnim, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),

        Animated.timing(backdropAnim, { toValue: 1, duration: 280, useNativeDriver: true }),

      ]).start();

    });

  };



  const closeSidebar = () => {

    Animated.parallel([

      Animated.timing(slideAnim, { toValue: -SIDEBAR_WIDTH, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }),

      Animated.timing(foldAnim, { toValue: 0, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true }),

      Animated.timing(backdropAnim, { toValue: 0, duration: 220, useNativeDriver: true }),

    ]).start(() => setIsSidebarOpen(false));

  };

  const goTab = (tab: Tab) => {
    setActiveTab(tab);
    closeSidebar();
  };



  const nameChangeDaysLeft = userProfile.displayNameChangeDaysLeft ?? 0;
  const canChangeDisplayName = nameChangeDaysLeft <= 0;

  const handleSaveProfile = async (): Promise<boolean> => {
    const name = editName.trim();
    if (!name) {
      setProfileNotice({ message: 'Display name is required', variant: 'error' });
      return false;
    }

    const nameChanged = name !== (userProfile.fullName || '').trim();
    if (nameChanged && !canChangeDisplayName) {
      setProfileNotice({
        message: `Display name can be changed in ${nameChangeDaysLeft} day${nameChangeDaysLeft === 1 ? '' : 's'}.`,
        variant: 'error',
      });
      return false;
    }

    const nextUserId = sanitizeTalkieIdInput(editUserId);
    const idError = validateTalkieId(nextUserId);
    if (idError) {
      setProfileNotice({ message: idError, variant: 'error' });
      return false;
    }

    setSavingProfile(true);
    setProfileNotice(null);
    try {
      const updated = await updateProfile({
        displayName: name,
        interests: editInterests,
        age: userProfile.age,
        gender: userProfile.gender,
        avatarUri: avatarUri,
        userId: nextUserId,
      });
      onProfileUpdate?.({ ...userProfile, ...updated });
      const uid = updated.id || updated.userId || userProfile.id || userProfile.userId || updated.fullName;
      await saveLocalProfile(uid, {
        avatarUri: updated.avatarUri,
        interests: updated.interests,
        isVerified: updated.isVerified,
      });
      setEditName(updated.fullName);
      if (updated.userId) setEditUserId(updated.userId);
      setEditInterests(updated.interests);
      if (updated.avatarUri) setAvatarUri(updated.avatarUri);
      setSavedToast(true);
      setProfileNotice({ message: 'Profile saved successfully', variant: 'success' });
      return true;
    } catch (e) {
      setProfileNotice({
        message: toUserMessage(e, 'Could not save profile. Check your connection.'),
        variant: 'error',
      });
      return false;
    } finally {
      setSavingProfile(false);
    }
  };

  const openEditProfile = () => {
    setEditName(userProfile.fullName);
    setEditUserId(userProfile.userId || userDisplayId);
    setEditInterests(userProfile.interests);
    setProfileNotice(null);
    setSavedToast(false);
    setShowEditProfileScreen(true);
  };

  const isEditProfileDirty = () => {
    const nameChanged = editName.trim() !== (userProfile.fullName || '').trim();
    const idChanged = sanitizeTalkieIdInput(editUserId) !== (userProfile.userId || userDisplayId);
    const interestsChanged = JSON.stringify([...editInterests].sort())
      !== JSON.stringify([...(userProfile.interests || [])].sort());
    const avatarChanged = (avatarUri || '') !== (userProfile.avatarUri || '');
    return nameChanged || idChanged || interestsChanged || avatarChanged;
  };

  const discardEditProfile = () => {
    setEditName(userProfile.fullName);
    setEditUserId(userProfile.userId || userDisplayId);
    setEditInterests(userProfile.interests);
    setAvatarUri(userProfile.avatarUri);
    setProfileNotice(null);
    setSavedToast(false);
    setShowEditProfileScreen(false);
  };

  const applyPickedProfilePhoto = async (result: ImagePicker.ImagePickerResult) => {
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    if (!asset.base64) {
      showDialog('Invalid photo', 'Could not read this photo. Try another image.', 'error');
      return;
    }
    const mime = asset.mimeType && asset.mimeType.startsWith('image/')
      ? asset.mimeType
      : 'image/jpeg';
    const uri = `data:${mime};base64,${asset.base64}`;
    try {
      await validateProfileImage(uri);
      setAvatarUri(uri);
      // Persist immediately so photo stays until user changes it
      setSavingProfile(true);
      try {
        const updated = await updateProfile({
          displayName: (editName.trim() || userProfile.fullName),
          interests: editInterests.length ? editInterests : userProfile.interests,
          age: userProfile.age,
          gender: userProfile.gender,
          avatarUri: uri,
        });
        onProfileUpdate?.({ ...userProfile, ...updated, avatarUri: updated.avatarUri || uri });
        const uid = userProfile.id || userProfile.userId || userProfile.fullName;
        await saveLocalProfile(uid, {
          avatarUri: updated.avatarUri || uri,
          interests: updated.interests,
          isVerified: updated.isVerified,
        });
        if (updated.avatarUri) setAvatarUri(updated.avatarUri);
        setProfileNotice({ message: 'Profile photo saved', variant: 'success' });
      } catch (e: unknown) {
        // Keep local preview + cache even if server temporarily fails
        const uid = userProfile.id || userProfile.userId || userProfile.fullName;
        await saveLocalProfile(uid, { avatarUri: uri }).catch(() => {});
        onProfileUpdate?.({ ...userProfile, avatarUri: uri });
        const msg = toUserMessage(
          e,
          'Photo saved on this device. We will sync when you are back online.',
        );
        setProfileNotice({ message: msg, variant: 'error' });
      } finally {
        setSavingProfile(false);
      }
    } catch (e: unknown) {
      const msg = toUserMessage(e, 'Could not use this photo.');
      showDialog('Invalid photo', msg, 'error');
    }
  };

  const pickProfilePhotoFromFiles = async () => {
    try {
      const result = await launchGallerySafely({
        allowsEditing: false,
        aspect: [1, 1],
        quality: 0.45,
        base64: true,
      });
      await applyPickedProfilePhoto(result);
    } catch (e: unknown) {
      showDialog(
        'Gallery error',
        toUserMessage(e, 'Could not open files on this phone. Try taking a new photo.'),
        'error',
      );
    }
  };

  const pickProfilePhotoFromCamera = async () => {
    try {
      const result = await launchCameraSafely({
        allowsEditing: false,
        aspect: [1, 1],
        quality: 0.45,
        base64: true,
      });
      await applyPickedProfilePhoto(result);
    } catch (e: unknown) {
      showDialog(
        'Camera error',
        toUserMessage(e, 'Could not open camera. Allow camera permission and try again.'),
        'error',
      );
    }
  };

  const pickProfilePhoto = () => {
    // Infinix / Transsion: Google Photos Go + Photo Picker often crash.
    // Offer camera + system Files picker instead of the broken gallery picker.
    if (Platform.OS === 'android') {
      showAppDialog('Profile photo', 'Choose how to set your photo', [
        { text: 'Take photo', onPress: () => { void pickProfilePhotoFromCamera(); } },
        { text: 'Choose from files', onPress: () => { void pickProfilePhotoFromFiles(); } },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    void pickProfilePhotoFromFiles();
  };

  const toggleInterest = (tag: string) => {
    setEditInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 5 ? [...prev, tag] : prev,
    );
  };



  const handleShare = async () => {
    closeSidebar();
    try {
      // Prefer live API host so the download link works on the friend's phone
      await resolveApiBaseUrl().catch(() => {});
      const downloadUrl = getAppDownloadUrl();
      const message =
        `Hey! Join me on TalkieNest — safe anonymous chats.\n\n`
        + `Download the app here:\n${downloadUrl}`;
      await Share.share({
        message,
        title: 'Invite to TalkieNest',
        url: downloadUrl,
      });
    } catch { /* cancelled */ }
  };



  const userIdSearchCard = (
    <View style={styles.userSearchCard}>
      <TextInput
        value={talkieSearch}
        onChangeText={(t) => {
          setTalkieSearch(t);
          setTalkieSearchError('');
          setTalkieResult(null);
        }}
        placeholder="Search your spark by ID"
        placeholderTextColor={colors.textLight}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.userSearchInputFull}
        returnKeyType="search"
        onSubmitEditing={() => { void handleTalkieSearch(); }}
      />
      <TouchableOpacity
        onPress={() => { void handleTalkieSearch(); }}
        disabled={talkieSearching}
        activeOpacity={0.85}
        style={talkieSearching ? styles.userSearchPayBtnDisabled : undefined}
      >
        <LinearGradient
          colors={[...BUTTON_GRADIENT]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.userSearchPayBtn}
        >
          <Sparkles size={16} color="#fff" />
          <Text style={styles.userSearchPayBtnText}>
            {talkieSearching ? 'Searching…' : `Search for ${ID_SEARCH_COST} coins`}
          </Text>
        </LinearGradient>
      </TouchableOpacity>
      {!!talkieSearchError && (
        <Text style={styles.userSearchError}>{talkieSearchError}</Text>
      )}
      {talkieResult ? (
        <View style={styles.userSearchResult}>
          <GradientAvatar
            id={talkieResult.id}
            name={talkieResult.displayName}
            uri={talkieResult.avatarUri}
            size={40}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.userSearchName} numberOfLines={1}>
              {talkieResult.displayName}
            </Text>
            <Text style={styles.userSearchId} numberOfLines={1}>
              {talkieResult.userId} · {genderLabel(talkieResult.gender)} · {talkieResult.age}
            </Text>
            <Text style={[
              styles.userSearchOnline,
              { color: talkieResult.online ? colors.emerald600 : colors.textLight },
            ]}>
              {talkieResult.online ? 'Online' : 'Offline'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => { void handleOpenLookupChat(); }}
            disabled={openingLookup || !onOpenPeerChat}
            activeOpacity={0.9}
            style={(openingLookup || !onOpenPeerChat) ? { opacity: 0.5 } : undefined}
          >
            <LinearGradient
              colors={[...BUTTON_GRADIENT]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.userSearchChatBtn}
            >
              <Text style={styles.userSearchChatBtnText}>
                {openingLookup ? '…' : 'Chat'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );

  const tabs: { key: Tab; label: string; icon: typeof Compass }[] = [

    { key: 'explore', label: strings.tabs.nest, icon: Compass },

    { key: 'chats', label: strings.tabs.chats, icon: MessageSquare },

    { key: 'profile', label: strings.tabs.profile, icon: User },

  ];



  const sidebarItems = [
    { icon: HelpCircle, label: 'How it Works', onPress: () => { setShowHowItWorks(true); closeSidebar(); } },
    { icon: Settings, label: 'Settings', onPress: () => { setShowSettings(true); closeSidebar(); } },
    {
      icon: Sparkles,
      label: 'Coins',
      onPress: () => { setShowCoinsScreen(true); closeSidebar(); },
      value: coins.toLocaleString(),
    },
    { icon: Share2, label: 'Invite Friends', onPress: handleShare },
    { icon: Info, label: 'About TalkieNest', onPress: () => { setShowAbout(true); closeSidebar(); } },
  ];



  const foldOpacity = foldAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 0.85, 1] });



  if (showCoinsScreen) {

    return (

      <CoinsScreen

        userId={userProfile.id ?? ''}

        onClose={() => { setShowCoinsScreen(false); refreshWallet(); }}

        onWalletUpdate={(w) => {
          setCoins(w.balance);
          setHasPurchased(w.hasPurchased);
          setWelcomeBonusClaimed(w.welcomeBonusClaimed);
        }}

      />

    );

  }



  return (

    <View style={styles.root}>

      <View style={styles.header}>

        <TouchableOpacity
          onPress={openSidebar}
          style={styles.headerBtn}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
        >

          <Menu size={22} color={colors.textGray} />

        </TouchableOpacity>

        <View style={styles.headerBrand} pointerEvents="none">
          <AppBrandLogo variant="header" />
        </View>

        {!isSidebarOpen && (
          <TouchableOpacity
            onPress={() => setShowCoinsScreen(true)}
            style={styles.coinPill}
            accessibilityRole="button"
            accessibilityLabel={
              welcomeBonusClaimed
                ? `Coins balance ${coins.toLocaleString()}`
                : `Coins balance ${coins.toLocaleString()}. Claim your welcome bonus`
            }
          >
            <View style={styles.coinDot} />
            <Text style={styles.coinText}>{coins.toLocaleString()}</Text>
            {!welcomeBonusClaimed ? (
              <Text style={styles.upgradeHint}>Claim bonus</Text>
            ) : null}
          </TouchableOpacity>
        )}

      </View>



      {activeTab === 'chats' ? (
        <FlatList
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          data={chatHistory}
          keyExtractor={chatSessionKey}
          showsVerticalScrollIndicator={false}
          // Low-end tuning: render a screenful first, then small batches.
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={7}
          ListHeaderComponent={(
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Find by User ID</Text>
              <Text style={styles.sectionSub}>Type a User ID to send a chat request.</Text>
              {userIdSearchCard}
              <ChatRequestsList onAccepted={(peerId) => onOpenPeerChat?.(peerId)} />
              <Text style={[styles.sectionTitle, { marginTop: spacing.sm }]}>Recent Chats</Text>
            </View>
          )}
          ListEmptyComponent={!chatsLoaded ? <ChatListSkeleton /> : (
            <View style={styles.emptyChats}>
              <MessageSquare size={40} color={colors.rose200} />
              <Text style={styles.emptyTitle}>No chats yet</Text>
              <Text style={styles.emptySub}>
                Chats save when both of you continue. Open Chats anytime to pick up where you left off.
              </Text>
              <GradientButton label="Find someone now" onPress={onStartSearching} style={{ marginTop: spacing.md, width: '100%' }} />
            </View>
          )}
          renderItem={({ item: session }) => {
            const lastMsg = session.messages[session.messages.length - 1];
            const preview = chatLastPreview(lastMsg);
            const unread = unreadMap[session.friendId] || 0;
            const isBlocked = !session.isAiChat && blockedIds.has(session.friendId);
            const isOnline = !session.isAiChat && !!peerOnlineMap[session.friendId];
            const dateLabel = formatChatListDate(
              lastMsg?.createdAt,
              session.lastMessageAt,
              lastMessageAtFromMessages(session.messages),
            );
            const rowOpen = deleteReadyId === session.id;
            const deleteLabel = `Delete chat with ${session.friendName}`;
            return (
              <SwipeToDeleteRow
                isOpen={rowOpen}
                onOpenChange={(open) => setDeleteReadyId(open ? session.id : null)}
                onDelete={() => confirmDeleteChat(session)}
                deleteLabel={deleteLabel}
                actionColor={colors.red500}
                borderRadius={radius.lg}
                containerStyle={[styles.chatRowWrap, cardShadowStyle]}
                style={styles.chatRow}
              >
                <TouchableOpacity
                  style={styles.chatRowMain}
                  onPress={() => {
                    if (rowOpen) {
                      setDeleteReadyId(null);
                      return;
                    }
                    setDeleteReadyId(null);
                    onResumeChat(session);
                  }}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`Chat with ${session.friendName}${unread > 0 ? `, ${unread} unread` : ''}`}
                  accessibilityHint="Swipe left to delete"
                  accessibilityActions={[{ name: 'delete', label: deleteLabel }]}
                  onAccessibilityAction={(e) => {
                    if (e.nativeEvent.actionName === 'delete') confirmDeleteChat(session);
                  }}
                >
                  <View style={styles.chatAvatarWrap}>
                    <GradientAvatar id={session.friendId} name={session.friendName} size={44} />
                    {isOnline ? <View style={styles.chatPresenceDot} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.chatRowTop}>
                      <Text style={[styles.chatName, unread > 0 && styles.chatNameUnread]} numberOfLines={1}>
                        {session.friendName}
                      </Text>
                      {isBlocked ? (
                        <Text style={styles.chatBlockedBadge}>Blocked</Text>
                      ) : null}
                    </View>
                    <Text style={[styles.chatPreview, unread > 0 && styles.chatPreviewUnread]} numberOfLines={1}>
                      {isBlocked ? 'You blocked this user' : preview}
                    </Text>
                    {!!dateLabel && (
                      <Text style={styles.chatDate}>{dateLabel}</Text>
                    )}
                  </View>
                  {unread > 0 && !isBlocked ? (
                    <View style={styles.chatRowUnreadBadge}>
                      <Text style={styles.chatRowUnreadText} maxFontSizeMultiplier={MAX_FONT_SCALE_TIGHT}>{unread > 99 ? '99+' : unread}</Text>
                    </View>
                  ) : !isBlocked ? (
                    <ChevronRight size={16} color={colors.textLight} />
                  ) : null}
                </TouchableOpacity>
                {isBlocked ? (
                  <TouchableOpacity
                    style={styles.chatUnblockBtn}
                    onPress={() => {
                      void handleUnblockFriend(session.friendId, session.friendName);
                    }}
                    hitSlop={8}
                  >
                    <UserCheck size={14} color={colors.emerald400} />
                    <Text style={styles.chatUnblockText}>Unblock</Text>
                  </TouchableOpacity>
                ) : null}
              </SwipeToDeleteRow>
            );
          }}
        />
      ) : (
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>

        {activeTab === 'explore' && (

          <View style={styles.section}>

            <View style={styles.statsRow}>

              <TouchableOpacity
                style={[styles.statChip, dailyStatus && !dailyStatus.claimedToday && styles.statChipClaim]}
                onPress={openStreakInfo}
                activeOpacity={0.85}
                disabled={claimingDaily}
                accessibilityRole="button"
                accessibilityLabel={
                  dailyStatus && !dailyStatus.claimedToday
                    ? `Claim daily reward, ${dailyStatus.nextReward} coins`
                    : `${streak} day streak`
                }
              >

                <Star size={14} color={colors.orange400} />

                <Text style={styles.statText}>
                  {claimingDaily
                    ? 'Claiming…'
                    : dailyStatus && !dailyStatus.claimedToday
                      ? `Claim +${dailyStatus.nextReward} coins`
                      : `${streak} day streak`}
                </Text>

              </TouchableOpacity>

              {typeof onlineCount === 'number' ? (
                <View style={styles.onlinePill} accessibilityLabel={`${onlineCount} users online`}>
                  <View style={styles.onlineDot} />
                  <Text style={styles.onlinePillText}>{onlineCount.toLocaleString()} online</Text>
                </View>
              ) : null}

            </View>



            <Text style={styles.sectionTitle}>Find someone to talk</Text>

            <Text style={styles.sectionSub}>Chat for 90 seconds. Easy, simple, and private.</Text>



            <View style={[styles.matchCard, cardShadowStyle]}>

              <View style={styles.cardGlow} />

              <View style={styles.compassWrap}>

                <View style={styles.pulseRing} />

                <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.compassCircle}>

                  <Compass size={32} color="#fff" />

                </LinearGradient>

              </View>

              <Text style={styles.cardTitle}>Enter the Nest</Text>

              <GradientButton
                label="Start Searching"
                onPress={onStartSearching}
                style={styles.searchBtn}
                accessibilityLabel="Start Searching"
              />

              <View
                style={styles.privacyChipRow}
                accessible
                accessibilityLabel="Safe and private: chats stay private, your name stays protected, chat anonymously"
              >
                <View style={styles.privacyChip}>
                  <Lock size={14} color={colors.emerald600} />
                  <Text style={styles.privacyChipText} numberOfLines={2}>Private chats</Text>
                </View>
                <View style={styles.privacyChip}>
                  <EyeOff size={14} color={colors.emerald600} />
                  <Text style={styles.privacyChipText} numberOfLines={2}>Name hidden</Text>
                </View>
                <View style={styles.privacyChip}>
                  <VenetianMask size={14} color={colors.emerald600} />
                  <Text style={styles.privacyChipText} numberOfLines={2}>Anonymous</Text>
                </View>
              </View>

              <View style={styles.nestInterestRow}>
                <Text style={styles.nestInterestText} numberOfLines={1}>
                  {editInterests.length > 0
                    ? `Interests: ${editInterests.slice(0, 2).join(', ')}${editInterests.length > 2 ? ` +${editInterests.length - 2}` : ''}`
                    : 'No interests selected'}
                </Text>
                <TouchableOpacity
                  onPress={openEditProfile}
                  hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Edit interests"
                >
                  <Text style={styles.nestInterestEdit}>Edit</Text>
                </TouchableOpacity>
              </View>

            </View>


          </View>

        )}



        {activeTab === 'profile' && (

          <View style={styles.section}>

            <AppNotice
              message={profileNotice?.message || (savedToast ? 'Profile saved successfully' : '')}
              variant={profileNotice?.variant || 'success'}
              visible={!!profileNotice || savedToast}
              onHide={() => { setProfileNotice(null); setSavedToast(false); }}
              autoHideMs={3200}
            />

            {profileLoading ? <ProfileSkeleton /> : (<>
            <View style={[styles.profileHero, cardShadowStyle]}>

              <LinearGradient
                colors={[colors.primaryLight, colors.primary, colors.primaryDark]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.profileCover}
              >
                <View style={styles.profileHeaderRow}>
                  <TouchableOpacity
                    style={styles.profileAvatarWrap}
                    onPress={openEditProfile}
                    activeOpacity={0.85}
                  >
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={styles.profileAvatarImg} />
                    ) : (
                      <View style={styles.profileAvatar}>
                        <Text style={styles.profileAvatarText}>{(editName.trim().charAt(0) || '?').toUpperCase()}</Text>
                      </View>
                    )}
                    <View style={styles.editPencilBadge}>
                      <Edit3 size={13} color={colors.textDark} />
                    </View>
                  </TouchableOpacity>

                  <View style={styles.profileIdentity}>
                    <View style={styles.nameVerifiedRow}>
                      <Text style={styles.profileName} numberOfLines={1}>{editName}</Text>
                      {isVerified && (
                        <View style={styles.profileVerifiedBadge}>
                          <ShieldCheck size={12} color="#fff" />
                          <Text style={styles.profileVerifiedText}>Verified</Text>
                        </View>
                      )}
                      {!isVerified && verificationStatus === 'pending' && (
                        <View style={styles.profilePendingBadge}>
                          <Text style={styles.profilePendingText}>Pending</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.profileId} numberOfLines={1}>@{userDisplayId}</Text>
                  </View>
                </View>
              </LinearGradient>

              <View style={styles.profileBody}>
              <View style={styles.profileMetaRow}>

                <View style={styles.metaPill}><Text style={styles.metaPillText}>{strings.common.years(userProfile.age)}</Text></View>

                <View style={styles.metaPill}><Text style={styles.metaPillText}>{genderLabel(userProfile.gender)}</Text></View>

                <TouchableOpacity style={[styles.metaPill, styles.streakPill]} onPress={openStreakInfo} activeOpacity={0.85}>

                  <Star size={10} color={colors.orange400} />

                  <Text style={styles.metaPillText}>{streak} day streak</Text>

                </TouchableOpacity>

              </View>



              <View style={styles.profileInterestSection}>
                <Text style={styles.interestBoxLabel}>Your interests</Text>
                <InterestScrollBox
                  interests={editInterests}
                  variant="chips"
                  emptyLabel="No interests selected"
                  style={styles.profileInterestBox}
                />
              </View>

              <TouchableOpacity
                style={styles.editProfileTextBtn}
                onPress={openEditProfile}
                accessibilityRole="button"
                accessibilityLabel="Edit profile"
              >
                <Edit3 size={14} color={colors.primary} />
                <Text style={styles.editProfileTextBtnLabel}>Edit profile</Text>
              </TouchableOpacity>

              <View style={styles.profileActions}>

                <TouchableOpacity style={styles.profileActionBtn} onPress={() => setShowCoinsScreen(true)}>

                  <Sparkles size={18} color={colors.primary} />

                  <Text style={styles.profileActionLabel}>Coins</Text>

                  <Text style={styles.profileActionValue}>{coins.toLocaleString()}</Text>

                </TouchableOpacity>

                <TouchableOpacity style={styles.profileActionBtn} onPress={() => setActiveTab('chats')}>

                  <MessageSquare size={18} color={colors.primary} />

                  <Text style={styles.profileActionLabel}>Chats</Text>

                  <Text style={styles.profileActionValue}>{chatHistory.length}</Text>

                </TouchableOpacity>

              </View>

              {!isVerified && (
                <View style={styles.profileBtnRow}>
                  <GradientButton
                    label={verificationStatus === 'pending' ? 'Review status' : 'Verify'}
                    onPress={() => setShowVerifyScreen(true)}
                    style={{ flex: 1 }}
                    textStyle={styles.profileBtnText}
                  />
                </View>
              )}
              </View>

            </View>

            {(isVerified || verificationStatus === 'pending' || verificationStatus === 'rejected') && (
              <VerificationSection
                userId={userProfile.id || userProfile.userId || userProfile.fullName}
                isVerified={isVerified}
                verificationStatus={verificationStatus}
                onSubmitted={() => {
                  setVerificationStatus('pending');
                  setIsVerified(false);
                  onProfileUpdate?.({
                    ...userProfile,
                    isVerified: false,
                    verificationStatus: 'pending',
                  });
                }}
              />
            )}
            </>)}

          </View>

        )}



      </ScrollView>
      )}

      <ExploreBannerAd />

      <View style={styles.tabBar} accessibilityRole="tablist">

        {tabs.map(({ key, label, icon: Icon }) => {
          const chatsUnread = key === 'chats'
            ? chatHistory.reduce((s, session) => s + (Number(unreadMap[session.friendId]) || 0), 0)
            : 0;

          return (

          <TouchableOpacity
            key={key}
            onPress={() => setActiveTab(key)}
            style={styles.tabItem}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === key }}
            accessibilityLabel={chatsUnread > 0 ? strings.tabs.unread(label, chatsUnread) : label}
          >

            <View style={styles.tabIconWrap}>
              <Icon size={20} color={activeTab === key ? colors.primary : colors.textLight} />
              {chatsUnread > 0 && (
                <View style={styles.tabUnreadBadge}>
                  <Text style={styles.tabUnreadText} maxFontSizeMultiplier={MAX_FONT_SCALE_TIGHT}>{chatsUnread > 99 ? '99+' : chatsUnread}</Text>
                </View>
              )}
            </View>

            <Text
              style={[styles.tabLabel, activeTab === key && styles.tabLabelActive]}
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_FONT_SCALE_TIGHT}
            >{label}</Text>

          </TouchableOpacity>

          );
        })}

      </View>



      <Modal visible={showVerifyScreen} animationType="slide" onRequestClose={() => setShowVerifyScreen(false)}>
        <View style={styles.verifyScreen}>
          <View style={[styles.verifyHeader, { paddingTop: insets.top + spacing.md }]}>
            <TouchableOpacity
              onPress={() => setShowVerifyScreen(false)}
              style={styles.verifyBackBtn}
              accessibilityRole="button"
              accessibilityLabel={strings.a11y.closeVerification}
            >
              <X size={22} color={colors.textGray} />
            </TouchableOpacity>
            <Text style={styles.verifyTitle}>Profile Verification</Text>
            <View style={{ width: 32 }} />
          </View>
          <ScrollView contentContainerStyle={styles.verifyBody} showsVerticalScrollIndicator={false}>
            <VerificationSection
              userId={userProfile.id || userProfile.userId || userProfile.fullName}
              isVerified={isVerified}
              verificationStatus={verificationStatus}
              onSubmitted={() => {
                setVerificationStatus('pending');
                setIsVerified(false);
                onProfileUpdate?.({
                  ...userProfile,
                  isVerified: false,
                  verificationStatus: 'pending',
                });
                setShowVerifyScreen(false);
                setProfileNotice({
                  message: 'Documents submitted — waiting for admin approval',
                  variant: 'success',
                });
              }}
            />
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showEditProfileScreen} animationType="slide" onRequestClose={() => {
        if (isEditProfileDirty()) {
          showAppDialog('Discard changes?', 'You have unsaved profile changes.', [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Discard', style: 'destructive', onPress: discardEditProfile },
          ]);
          return;
        }
        discardEditProfile();
      }}>
        <KeyboardAvoidingView
          style={styles.verifyScreen}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'android' ? 0 : insets.top}
        >
          <View style={[styles.verifyHeader, { paddingTop: insets.top + spacing.md }]}>
            <TouchableOpacity
              onPress={() => {
                if (isEditProfileDirty()) {
                  showAppDialog('Discard changes?', 'You have unsaved profile changes.', [
                    { text: 'Keep editing', style: 'cancel' },
                    { text: 'Discard', style: 'destructive', onPress: discardEditProfile },
                  ]);
                  return;
                }
                discardEditProfile();
              }}
              style={styles.verifyBackBtn}
              accessibilityRole="button"
              accessibilityLabel={strings.a11y.closeEditProfile}
            >
              <X size={22} color={colors.textGray} />
            </TouchableOpacity>
            <Text style={styles.verifyTitle}>Update Profile</Text>
            <View style={{ width: 32 }} />
          </View>
          <ScrollView
            style={styles.editProfileBody}
            contentContainerStyle={styles.editProfileBodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.fieldLabel}>Display Name</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              style={[styles.profileInput, !canChangeDisplayName && styles.profileInputLocked]}
              placeholder="Your name"
              placeholderTextColor={colors.textLight}
              editable={canChangeDisplayName}
            />
            <Text style={styles.editIdHint}>
              {canChangeDisplayName
                ? 'You can change your display name once every 60 days.'
                : `Display name locked — change available in ${nameChangeDaysLeft} day${nameChangeDaysLeft === 1 ? '' : 's'}.`}
            </Text>

            <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>Username (Talkie ID)</Text>
            <TextInput
              value={editUserId}
              onChangeText={(t) => setEditUserId(sanitizeTalkieIdInput(t))}
              style={styles.profileInput}
              placeholder="Choose your unique ID"
              placeholderTextColor={colors.textLight}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={32}
            />
            <Text style={styles.editIdHint}>Letters, numbers, - and _ only · 3–32 characters</Text>

            <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>Profile Photo</Text>
            <TouchableOpacity style={styles.editPhotoRow} onPress={pickProfilePhoto} activeOpacity={0.85}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.editPhotoThumb} />
              ) : (
                <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.editPhotoThumb}>
                  <Text style={styles.editPhotoInitial}>{(editName.trim().charAt(0) || '?').toUpperCase()}</Text>
                </LinearGradient>
              )}
              <Text style={styles.editPhotoHint}>Tap to change photo</Text>
            </TouchableOpacity>

            <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>Interests (tap to add/remove, max 5)</Text>
            <InterestEditScrollBox
              options={INTEREST_OPTIONS}
              selected={editInterests}
              maxSelections={5}
              onToggle={toggleInterest}
              fill
              style={styles.editInterestsFill}
            />

            <GradientButton
              label={savingProfile ? 'Saving...' : 'Save Profile'}
              onPress={() => {
                void handleSaveProfile().then((ok) => {
                  if (ok) setShowEditProfileScreen(false);
                });
              }}
              disabled={savingProfile}
              style={styles.editSaveBtn}
            />

            <AppNotice
              message={profileNotice?.message || (savedToast ? 'Profile saved successfully' : '')}
              variant={profileNotice?.variant || 'success'}
              visible={!!profileNotice || savedToast}
              onHide={() => { setProfileNotice(null); setSavedToast(false); }}
              autoHideMs={2800}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>



      <Modal
        visible={isSidebarOpen}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeSidebar}
      >
        <View style={styles.sidebarModalRoot}>

          <Animated.View style={[styles.sidebarBackdrop, { opacity: backdropAnim }]}>

            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={closeSidebar}
              accessibilityRole="button"
              accessibilityLabel={strings.a11y.closeMenu}
            />

          </Animated.View>

          <Animated.View

            style={[

              styles.sidebar,

              { paddingTop: insets.top + spacing.lg },

              {

                transform: [{ translateX: slideAnim }],

                opacity: foldOpacity,

              },

            ]}

          >

            <View style={styles.sidebarHeader}>

              <Text style={styles.sidebarTitle}>Menu</Text>

              <TouchableOpacity
                onPress={closeSidebar}
                hitSlop={4}
                style={styles.sidebarCloseBtn}
                accessibilityRole="button"
                accessibilityLabel={strings.a11y.closeMenu}
              >

                <X size={20} color={colors.textGray} />

              </TouchableOpacity>

            </View>



            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => {
                closeSidebar();
                setActiveTab('profile');
              }}
              accessibilityRole="button"
              accessibilityLabel="View profile"
            >
              <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.sidebarHero}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.sidebarAvatarImg} />
                ) : (
                  <View style={styles.sidebarAvatar}>
                    <Text style={styles.sidebarAvatarText}>{(userProfile.fullName.trim().charAt(0) || '?').toUpperCase()}</Text>
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.sidebarName} numberOfLines={1}>{userProfile.fullName}</Text>
                  <Text style={styles.sidebarId} numberOfLines={1}>@{userDisplayId}</Text>
                </View>
                <ChevronRight size={18} color={colors.white} />
              </LinearGradient>
            </TouchableOpacity>



            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={styles.sidebarScroll}>

              {sidebarItems.map((item) => (

                <TouchableOpacity key={item.label} style={styles.sidebarItem} onPress={item.onPress} activeOpacity={0.7}>

                  <View style={styles.sidebarIconWrap}>

                    <item.icon size={18} color={colors.primary} />

                  </View>

                  <Text style={styles.sidebarItemText}>{item.label}</Text>

                  {'value' in item && item.value ? (
                    <Text style={styles.sidebarItemValue}>{item.value}</Text>
                  ) : null}

                </TouchableOpacity>

              ))}

              <View style={styles.sidebarThemeBlock}>
                <View style={styles.sidebarItem}>
                  <View style={styles.sidebarIconWrap}>
                    {mode === 'dark'
                      ? <Moon size={18} color={colors.primary} />
                      : <Sun size={18} color={colors.primary} />}
                  </View>
                  <Text style={styles.sidebarItemText}>Theme</Text>
                </View>
                <View style={styles.themeToggleRow}>
                  <TouchableOpacity
                    style={[styles.themeToggleBtn, mode === 'light' && styles.themeToggleBtnActive]}
                    onPress={() => setMode('light')}
                    activeOpacity={0.85}
                  >
                    <Sun size={14} color={mode === 'light' ? colors.white : colors.textGray} />
                    <Text style={[styles.themeToggleText, mode === 'light' && styles.themeToggleTextActive]}>Light</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.themeToggleBtn, mode === 'dark' && styles.themeToggleBtnActive]}
                    onPress={() => setMode('dark')}
                    activeOpacity={0.85}
                  >
                    <Moon size={14} color={mode === 'dark' ? colors.white : colors.textGray} />
                    <Text style={[styles.themeToggleText, mode === 'dark' && styles.themeToggleTextActive]}>Dark</Text>
                  </TouchableOpacity>
                </View>
              </View>

            </ScrollView>

            <TouchableOpacity
              style={[styles.sidebarItem, styles.sidebarLogout]}
              onPress={() => { setShowLogoutModal(true); closeSidebar(); }}
              activeOpacity={0.7}
            >
              <View style={[styles.sidebarIconWrap, { backgroundColor: mode === 'dark' ? '#2a1518' : '#fef2f2' }]}>
                <LogOut size={18} color={colors.red500} />
              </View>
              <Text style={[styles.sidebarItemText, { color: colors.red500 }]}>Logout</Text>
            </TouchableOpacity>

          </Animated.View>

        </View>
      </Modal>



      <Modal visible={showHowItWorks} transparent animationType="fade" onRequestClose={() => setShowHowItWorks(false)}>

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <HelpCircle size={28} color={colors.primary} />

            <Text style={styles.modalTitle}>How it Works</Text>

            <View style={styles.stepsList}>

              {[

                'Tap Start Searching to meet someone in the Nest.',

                'Chat for 90 seconds — keep it simple and private.',

                'Like the chat? Choose Safe Zone to keep talking.',

                'You can talk to many people — old chats stay in Chats. Skip only ends that chat.',

              ].map((step, i) => (

                <View key={step} style={styles.stepRow}>

                  <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>

                  <Text style={styles.stepText}>{step}</Text>

                </View>

              ))}

            </View>

            <GradientButton label="Got it" onPress={() => setShowHowItWorks(false)} />

          </View>

        </View>

      </Modal>



      <Modal visible={showSettings} transparent animationType="fade" onRequestClose={() => setShowSettings(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.settingsModalCard]}>
            <Settings size={28} color={colors.primary} />
            <Text style={styles.modalTitle}>Settings</Text>

            <ScrollView
              style={styles.settingsScroll}
              contentContainerStyle={styles.settingsScrollContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <Text style={styles.settingsSectionLabel}>Preferences</Text>
              <View style={styles.settingRow}>
                <View style={styles.settingLeft}>
                  <Bell size={18} color={colors.textGray} />
                  <Text style={styles.settingLabel}>Notifications</Text>
                </View>
                <Switch
                  value={notificationsOn}
                  onValueChange={(v) => { void handleNotificationsToggle(v); }}
                  trackColor={{ false: '#e5e7eb', true: colors.rose200 }}
                  thumbColor={notificationsOn ? colors.primary : '#f4f4f5'}
                />
              </View>

              <Text style={styles.settingsSectionLabel}>Legal & Support</Text>
              <TouchableOpacity
                style={styles.settingLinkRow}
                onPress={() => { void openTermsOfService(); }}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <FileText size={18} color={colors.textGray} />
                  <Text style={styles.settingLabel}>Terms of Service</Text>
                </View>
                <ChevronRight size={18} color={colors.textLight} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.settingLinkRow}
                onPress={() => { void openPrivacyPolicy(); }}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <Shield size={18} color={colors.textGray} />
                  <Text style={styles.settingLabel}>Privacy Policy</Text>
                </View>
                <ChevronRight size={18} color={colors.textLight} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.settingLinkRow}
                onPress={() => {
                  void Linking.openURL(SUPPORT_MAILTO).catch(() => {
                    showAppDialog('Contact Support', `Email us at ${SUPPORT_EMAIL}`);
                  });
                }}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <Mail size={18} color={colors.textGray} />
                  <Text style={styles.settingLabel}>Contact Support</Text>
                </View>
                <ChevronRight size={18} color={colors.textLight} />
              </TouchableOpacity>
              <Text style={styles.settingsHint}>{SUPPORT_EMAIL}</Text>

              <Text style={styles.settingsSectionLabel}>Account</Text>
              <TouchableOpacity
                style={styles.settingLinkRow}
                onPress={() => setShowChangePassword(true)}
                activeOpacity={0.7}
              >
                <View style={styles.settingLeft}>
                  <KeyRound size={18} color={colors.textGray} />
                  <Text style={styles.settingLabel}>Change Password</Text>
                </View>
                <ChevronRight size={18} color={colors.textLight} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.deleteAccountBtn}
                onPress={() => setShowDeleteAccountModal(true)}
                activeOpacity={0.7}
              >
                <Trash2 size={18} color={colors.red500} />
                <Text style={styles.deleteAccountText}>Delete Account</Text>
              </TouchableOpacity>

              <Text style={styles.settingVersion}>TalkieNest v{APP_VERSION}</Text>
            </ScrollView>

            <TouchableOpacity onPress={() => setShowSettings(false)} style={styles.modalClose}>
              <Text style={styles.modalCloseText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showAbout} transparent animationType="fade" onRequestClose={() => setShowAbout(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, styles.aboutModalCard]}>
            <ScrollView
              style={styles.aboutScroll}
              contentContainerStyle={styles.aboutScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <AppBrandLogo variant="full" width={160} />
              <Text style={styles.modalSub}>
                A private, anonymous chat app where you can meet new people safely —
                without sharing your phone number or email.
              </Text>

              <View style={styles.aboutPoints}>
                <Text style={styles.aboutPoint}>• Anonymous matching & timed chats</Text>
                <Text style={styles.aboutPoint}>• Safe Zone when both people want to continue</Text>
                <Text style={styles.aboutPoint}>• Profile verification for trusted chats</Text>
                <Text style={styles.aboutPoint}>• Report & block tools to stay in control</Text>
                <Text style={styles.aboutPoint}>• Your Talkie ID stays private unless you share it</Text>
              </View>

              <Text style={styles.aboutMission}>
                Our goal is simple: real conversations, less risk, and privacy first.
              </Text>

              <Text style={styles.versionText}>Version {APP_VERSION}</Text>
              <Text style={styles.settingsHint}>Support: {SUPPORT_EMAIL}</Text>
            </ScrollView>

            <View style={styles.aboutActions}>
              <TouchableOpacity
                style={styles.aboutLinkBtn}
                onPress={() => { void openTermsOfService(); }}
                activeOpacity={0.7}
              >
                <Text style={styles.aboutLinkText}>Terms</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.aboutLinkBtn}
                onPress={() => { void openPrivacyPolicy(); }}
                activeOpacity={0.7}
              >
                <Text style={styles.aboutLinkText}>Privacy</Text>
              </TouchableOpacity>
              <GradientButton label="Close" onPress={() => setShowAbout(false)} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>



      <ChangePasswordModal visible={showChangePassword} onClose={() => setShowChangePassword(false)} />

      <Modal visible={showDeleteAccountModal} transparent animationType="fade" onRequestClose={() => { setShowDeleteAccountModal(false); resetDeleteAccountForm(); }}>

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <Trash2 size={28} color={colors.red500} />

            <Text style={styles.modalTitle}>Delete Account?</Text>

            <Text style={styles.modalSub}>
              This permanently deletes your profile, coins, verification data, and chat history on our servers. This cannot be undone.
            </Text>

            <Text style={styles.deleteFieldLabel}>Password</Text>
            <TextInput
              value={deletePassword}
              onChangeText={setDeletePassword}
              placeholder="Your account password"
              placeholderTextColor={colors.textLight}
              style={styles.deleteInput}
              secureTextEntry
              autoCapitalize="none"
              editable={!deletingAccount}
            />

            <Text style={styles.deleteFieldLabel}>Type DELETE to confirm</Text>
            <TextInput
              value={deleteConfirmation}
              onChangeText={setDeleteConfirmation}
              placeholder="DELETE"
              placeholderTextColor={colors.textLight}
              style={styles.deleteInput}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!deletingAccount}
            />

            <Text style={styles.deleteSupportHint}>
              Need help? Email {SUPPORT_EMAIL}
            </Text>

            <View style={styles.modalActions}>

              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => { setShowDeleteAccountModal(false); resetDeleteAccountForm(); }}
                disabled={deletingAccount}
              >

                <Text style={styles.modalCancelText}>Cancel</Text>

              </TouchableOpacity>

              <GradientButton
                label={deletingAccount ? 'Deleting...' : 'Delete Forever'}
                onPress={() => { void handleDeleteAccount(); }}
                style={{ flex: 1 }}
                disabled={deletingAccount}
              />

            </View>

          </View>

        </View>

      </Modal>



      <Modal visible={showLogoutModal} transparent animationType="fade" onRequestClose={() => setShowLogoutModal(false)}>

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <LogOut size={28} color={colors.red400} />

            <Text style={styles.modalTitle}>Logout?</Text>

            <Text style={styles.modalSub}>Your profile will be cleared from this device.</Text>

            <View style={styles.modalActions}>

              <TouchableOpacity style={styles.modalCancel} onPress={() => setShowLogoutModal(false)}>

                <Text style={styles.modalCancelText}>Cancel</Text>

              </TouchableOpacity>

              <GradientButton label="Logout" onPress={() => { setShowLogoutModal(false); onNavigate(AppScreen.WELCOME); }} style={{ flex: 1 }} />

            </View>

          </View>

        </View>

      </Modal>

      <AppDialog {...dialog} />

    </View>

  );

}



function createStyles(colors: AppColorPalette) {
  return StyleSheet.create({

  root: { flex: 1, backgroundColor: colors.exploreBg },

  header: {

    minHeight: 56,
    paddingVertical: 8,
    backgroundColor: colors.card,

    borderBottomWidth: 1, borderBottomColor: colors.border,

    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',

    paddingHorizontal: spacing.lg,

  },

  headerBrand: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    overflow: 'visible',
    minHeight: 44,
  },

  headerBtn: { padding: 6 },

  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  logoDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },

  logoText: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.textDark },

  coinPill: {

    flexDirection: 'row', alignItems: 'center', gap: 6,

    backgroundColor: colors.rose100, paddingHorizontal: 14, paddingVertical: 6,

    borderRadius: radius.full, borderWidth: 1, borderColor: colors.rose200,

  },

  coinDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },

  coinText: { fontSize: fontSizes.xs, fontWeight: '800', color: colors.primary },

  upgradePill: {

    flexDirection: 'row', alignItems: 'center', gap: 5,

    backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 7,

    borderRadius: radius.full,

  },

  upgradeText: { fontSize: fontSizes.xs, fontWeight: '800', color: '#fff' },

  upgradeHint: {
    fontSize: fontSizes.xs, fontWeight: '800', color: colors.primary,
    marginLeft: 2, opacity: 0.9,
  },

  editProfileTextBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 12, marginTop: spacing.sm,
  },

  editProfileTextBtnLabel: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.primary },

  body: { flex: 1 },

  bodyContent: { padding: spacing.lg, paddingBottom: 100 },

  section: { gap: spacing.md },

  statsRow: { flexDirection: 'row', gap: spacing.sm },

  statChip: {

    flexDirection: 'row', alignItems: 'center', gap: 6,

    backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 8,

    borderRadius: radius.full, borderWidth: 1, borderColor: colors.border,

  },

  statText: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.textDark },

  statChipClaim: { borderWidth: 1, borderColor: colors.orange400, backgroundColor: colors.authBgTop },

  onlinePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.mutedBg, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: radius.full, borderWidth: 1, borderColor: colors.emerald400,
  },

  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.emerald400 },

  onlinePillText: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.emerald600 },

  sectionTitle: { ...typography.heading, color: colors.textDark },

  sectionSub: { fontSize: fontSizes.sm, color: colors.textGray, lineHeight: 18 },

  matchCard: {

    backgroundColor: colors.card, borderRadius: 32, padding: spacing.xl,

    alignItems: 'center', borderWidth: 1, borderColor: colors.rose200, marginTop: spacing.sm, overflow: 'hidden',

  },

  cardGlow: { position: 'absolute', top: 0, right: 0, width: 96, height: 96, backgroundColor: 'rgba(255,237,213,0.4)', borderBottomLeftRadius: 96 },

  compassWrap: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },

  pulseRing: { position: 'absolute', width: 88, height: 88, borderRadius: 44, backgroundColor: 'rgba(255,76,98,0.1)' },

  compassCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },

  cardTitle: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.textDark, marginBottom: spacing.xs },

  privacyChipRow: { flexDirection: 'row', gap: spacing.xs, width: '100%', marginTop: spacing.lg },

  privacyChip: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4,
    backgroundColor: colors.mutedBg, borderWidth: 1, borderColor: colors.emerald400,
    borderRadius: radius.full, paddingVertical: 6, paddingHorizontal: 6, minHeight: 32,
  },

  privacyChipText: { flexShrink: 1, fontSize: fontSizes.xs, fontWeight: '700', color: colors.emerald600, textAlign: 'center' },

  nestInterestRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    width: '100%', marginTop: spacing.md,
  },

  nestInterestText: { flexShrink: 1, fontSize: fontSizes.xs, color: colors.textGray },

  nestInterestEdit: { fontSize: fontSizes.xs, fontWeight: '800', color: colors.primary },

  interestBoxLabel: {
    fontSize: fontSizes.xs, fontWeight: '600', color: colors.textLight,
    alignSelf: 'center', marginBottom: 4, letterSpacing: 0.4, textTransform: 'uppercase',
  },
  profileInterestSection: {
    width: '100%',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    alignItems: 'center',
  },
  profileInterestBox: { width: '100%' },

  tagRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },

  tag: { backgroundColor: colors.rose50, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full },

  tagText: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.primary },

  searchBtn: { marginTop: spacing.lg, width: '100%' },

  profileHero: {
    backgroundColor: colors.card, borderRadius: radius.xl, overflow: 'hidden',
    paddingBottom: 0,
  },

  profileCover: {
    width: '100%',
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },

  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },

  profileAvatarWrap: { position: 'relative' },

  profileAvatar: {
    width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: 'rgba(255,255,255,0.22)',
  },

  profileAvatarText: { fontSize: fontSizes.xxl, fontWeight: '800', color: colors.white },
  profileAvatarImg: {
    width: 84, height: 84, borderRadius: 42,
    borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)',
  },
  editPencilBadge: {
    position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)',
    ...shadows.button,
    shadowOpacity: 0.12,
    elevation: 2,
  },
  interestEditRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm },
  interestEditChip: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full,
    backgroundColor: colors.exploreBg, borderWidth: 1, borderColor: colors.rose200,
  },
  interestEditChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  interestEditChipText: { fontSize: fontSizes.xs, fontWeight: '600', color: colors.textGray },
  interestEditChipTextActive: { color: colors.white },

  onlineBadge: {
    position: 'absolute', bottom: 4, right: 4, width: 18, height: 18,
    borderRadius: 9, backgroundColor: colors.emerald400, borderWidth: 3, borderColor: colors.white,
  },

  profileIdentity: { flex: 1, minWidth: 0, gap: 4 },

  profileName: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.white, flexShrink: 1 },
  nameVerifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  profileVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.emerald400,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  profileVerifiedText: { color: '#fff', fontSize: fontSizes.xs, fontWeight: '800' },
  profilePendingBadge: {
    backgroundColor: 'rgba(254,243,199,0.95)',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  profilePendingText: { color: '#92400e', fontSize: fontSizes.xs, fontWeight: '800' },

  profileId: { fontSize: fontSizes.sm, color: 'rgba(255,255,255,0.88)', fontWeight: '600' },

  profileBody: {
    width: '100%',
    paddingBottom: spacing.lg,
  },

  profileMetaRow: {
    flexDirection: 'row', gap: 8, marginTop: spacing.md,
    flexWrap: 'wrap', justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },

  metaPill: { backgroundColor: colors.exploreBg, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.full },

  streakPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },

  metaPillText: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.textGray },

  interestScroll: { marginTop: spacing.md, maxHeight: 36 },

  interestRow: { gap: 8, paddingHorizontal: spacing.lg },

  interestChip: { backgroundColor: colors.rose50, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: colors.rose200 },

  interestChipText: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.primary },

  profileActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg, paddingHorizontal: spacing.lg, width: '100%' },

  profileActionBtn: {

    flex: 1, backgroundColor: colors.exploreBg, borderRadius: radius.lg,

    padding: spacing.md, alignItems: 'center', gap: 4,

  },

  profileActionLabel: { fontSize: fontSizes.xs, color: colors.textGray, fontWeight: '600' },

  profileActionValue: { fontSize: fontSizes.md, fontWeight: '800', color: colors.textDark },

  verifyProfileBtn: {
    marginTop: spacing.lg,
    marginHorizontal: spacing.lg,
    alignSelf: 'stretch',
  },
  profileBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginHorizontal: spacing.lg,
    alignItems: 'stretch',
  },
  profileBtnHalf: { flex: 1, minWidth: 0 },
  profileBtnText: { fontSize: fontSizes.sm, letterSpacing: 0.2 },
  editPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  editPhotoThumb: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editPhotoInitial: { fontSize: fontSizes.lg, fontWeight: '800', color: '#fff' },
  editPhotoHint: { fontSize: fontSizes.sm, color: colors.textGray, fontWeight: '600' },

  verifyScreen: { flex: 1, backgroundColor: colors.exploreBg },
  verifyHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingTop: spacing.xxl, paddingBottom: spacing.md,
    backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.rose200,
  },
  verifyBackBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  verifyTitle: { fontSize: fontSizes.md, fontWeight: '800', color: colors.textDark },
  verifyBody: {
    flexGrow: 1,
    padding: spacing.md,
    paddingBottom: spacing.xxl,
  },
  editProfileBody: {
    flex: 1,
  },
  editProfileBodyContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    flexGrow: 1,
  },
  editInterestsFill: {
    flex: 1,
    marginTop: spacing.xs,
    minHeight: 180,
  },
  editSaveBtn: {
    marginTop: spacing.md,
  },
  editIdHint: {
    fontSize: fontSizes.xs,
    color: colors.textLight,
    fontWeight: '500',
    marginTop: 6,
    marginLeft: 2,
  },

  editCard: { backgroundColor: colors.card, borderRadius: radius.xl, padding: spacing.xl },

  editHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.md },

  editTitle: { fontSize: fontSizes.md, fontWeight: '700', color: colors.textDark },

  fieldLabel: { fontSize: fontSizes.xs, fontWeight: '600', color: colors.textGray, marginBottom: 6 },

  profileInput: {

    width: '100%', height: 48, backgroundColor: colors.exploreBg,

    borderRadius: radius.md, paddingHorizontal: spacing.lg, fontSize: fontSizes.sm, color: colors.textDark,

    borderWidth: 1, borderColor: colors.rose200,

  },

  profileInputLocked: {
    opacity: 0.65,
  },

  savedToast: { color: colors.emerald600, fontWeight: '700', fontSize: fontSizes.xs, marginTop: spacing.sm, textAlign: 'center' },

  emptyChats: { alignItems: 'center', padding: spacing.xxl, gap: spacing.md },

  emptyTitle: { fontSize: fontSizes.md, fontWeight: '700', color: colors.textDark },

  emptySub: { fontSize: fontSizes.sm, color: colors.textGray, textAlign: 'center', lineHeight: 20 },

  userSearchCard: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.rose200,
    gap: 10,
  },
  userSearchTitle: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.textDark },
  userSearchHint: { fontSize: fontSizes.xs, color: colors.textLight, lineHeight: 16 },
  userSearchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  userSearchInput: {
    flex: 1,
    height: 44,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.rose200,
    paddingHorizontal: spacing.md,
    fontSize: fontSizes.sm,
    color: colors.textDark,
    backgroundColor: colors.rose50,
  },
  userSearchInputFull: {
    width: '100%',
    height: 48,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rose200,
    paddingHorizontal: spacing.md,
    fontSize: fontSizes.sm,
    color: colors.textDark,
    backgroundColor: colors.rose50,
  },
  userSearchBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userSearchPayBtn: {
    width: '100%',
    height: 52,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  userSearchPayBtnDisabled: { opacity: 0.5 },
  userSearchPayBtnText: {
    color: colors.white,
    fontSize: fontSizes.sm,
    fontWeight: '800',
  },
  userSearchError: { fontSize: fontSizes.xs, color: colors.red500, fontWeight: '600', marginTop: 2 },
  userSearchResult: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.rose50,
  },
  userSearchName: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textDark },
  userSearchId: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 1 },
  userSearchOnline: { fontSize: fontSizes.xs, fontWeight: '700', marginTop: 2 },
  userSearchChatBtn: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userSearchChatBtnText: { color: '#fff', fontWeight: '800', fontSize: fontSizes.xs },

  chatRowWrap: { marginBottom: spacing.sm, backgroundColor: colors.card },

  chatRow: {

    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,

    backgroundColor: colors.card, paddingVertical: spacing.md, paddingLeft: spacing.md, paddingRight: spacing.sm,

  },


  chatRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minWidth: 0,
  },

  chatAvatarWrap: { position: 'relative' },
  chatPresenceDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.emerald400,
    borderWidth: 2,
    borderColor: colors.card,
    zIndex: 2,
  },

  chatRowTop: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },

  chatOnlineRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chatOnlineDot: { width: 7, height: 7, borderRadius: 4 },
  chatOnlineDotOn: { backgroundColor: colors.emerald400 },
  chatOnlineDotOff: { backgroundColor: '#9ca3af' },
  chatOnlineText: { fontSize: fontSizes.xs, fontWeight: '600', color: colors.textGray },
  chatBlockedBadge: {
    fontSize: fontSizes.xs,
    fontWeight: '700',
    color: colors.red400,
    backgroundColor: '#fef2f2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  chatUnblockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.lg,
    backgroundColor: colors.mutedBg,
    borderWidth: 1,
    borderColor: colors.emerald400,
  },
  chatUnblockText: { fontSize: fontSizes.xs, fontWeight: '700', color: colors.emerald400 },

  chatName: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textDark },

  chatNameUnread: { fontWeight: '800', color: colors.textDark },


  chatPreview: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 2 },

  chatPreviewUnread: { color: colors.textDark, fontWeight: '600' },

  chatRowUnreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  chatRowUnreadText: { color: '#fff', fontSize: fontSizes.xs, fontWeight: '800' },

  chatDate: { fontSize: fontSizes.xs, color: colors.textLight, marginTop: 2 },

  deleteBtn: { padding: 4 },

  tabBar: {

    flexDirection: 'row', backgroundColor: colors.card,

    borderTopWidth: 1, borderTopColor: colors.border,

    paddingBottom: spacing.md, paddingTop: spacing.sm,

  },

  tabItem: { flex: 1, alignItems: 'center', gap: 4, minHeight: 44, justifyContent: 'center' },

  tabIconWrap: { position: 'relative', width: 28, height: 22, alignItems: 'center', justifyContent: 'center' },

  tabUnreadBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  tabUnreadText: { color: '#fff', fontSize: fontSizes.xs, fontWeight: '800', lineHeight: 14 },

  tabLabel: { fontSize: fontSizes.xs, fontWeight: '600', color: colors.textLight, textAlign: 'center', paddingHorizontal: 2 },

  tabLabelActive: { color: colors.primary },

  sidebarModalRoot: {
    flex: 1,
  },

  sidebarBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15,23,42,0.5)',
  },

  sidebar: {

    position: 'absolute', left: 0, top: 0, bottom: 0,

    width: SIDEBAR_WIDTH, maxWidth: '82%',

    backgroundColor: colors.card, paddingHorizontal: spacing.lg,

    paddingBottom: spacing.lg,

    shadowColor: '#0f172a', shadowOffset: { width: 8, height: 0 },

    shadowOpacity: 0.22, shadowRadius: 24, elevation: 24,

    borderTopRightRadius: 20, borderBottomRightRadius: 20,

  },

  sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },

  sidebarTitle: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.textDark },

  sidebarCloseBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.mutedBg, alignItems: 'center', justifyContent: 'center' },

  sidebarHero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, marginBottom: spacing.lg },

  sidebarAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },

  sidebarAvatarText: { color: colors.white, fontWeight: '800', fontSize: fontSizes.lg },
  sidebarAvatarImg: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)' },
  sidebarEditChip: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center', justifyContent: 'center',
  },
  sidebarItemValue: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.primary },
  sidebarThemeBlock: { marginTop: spacing.sm, marginBottom: spacing.sm },
  themeToggleRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 4, marginTop: 4 },
  themeToggleBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 10, borderRadius: radius.md,
    backgroundColor: colors.mutedBg, borderWidth: 1, borderColor: colors.border,
  },
  themeToggleBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  themeToggleText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.textGray },
  themeToggleTextActive: { color: colors.white },

  sidebarName: { fontSize: fontSizes.md, fontWeight: '700', color: colors.white },

  sidebarId: { fontSize: fontSizes.xs, color: 'rgba(255,255,255,0.85)', marginTop: 2 },

  sidebarScroll: { paddingBottom: spacing.xl },

  sidebarItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, paddingHorizontal: 4, borderRadius: radius.md },

  sidebarIconWrap: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.rose50, alignItems: 'center', justifyContent: 'center' },

  sidebarItemText: { fontSize: fontSizes.sm, fontWeight: '600', color: colors.textDark, flex: 1 },

  sidebarLogout: { marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, marginBottom: spacing.sm },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },

  modalCard: { backgroundColor: colors.card, borderRadius: radius.xl, padding: spacing.xl, width: '100%', maxWidth: 360, alignItems: 'center', gap: spacing.md },

  settingsModalCard: { maxHeight: '85%', paddingBottom: spacing.md },

  settingsScroll: { width: '100%', maxHeight: 420 },

  settingsScrollContent: { alignItems: 'stretch', gap: 2, paddingBottom: spacing.sm },

  settingsSectionLabel: {
    alignSelf: 'flex-start',
    fontSize: fontSizes.xs,
    fontWeight: '800',
    color: colors.textLight,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },

  settingsHint: { alignSelf: 'flex-start', fontSize: fontSizes.xs, color: colors.textLight, marginBottom: spacing.sm },

  aboutModalCard: { maxHeight: '85%', paddingBottom: spacing.md },

  aboutScroll: { width: '100%', maxHeight: 420 },

  aboutScrollContent: { alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.sm },

  aboutTitle: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.textDark, marginTop: spacing.xs },

  aboutPoints: { alignSelf: 'stretch', gap: 6, marginTop: spacing.sm },

  aboutPoint: { fontSize: fontSizes.sm, color: colors.textGray, lineHeight: 19 },

  aboutMission: {
    fontSize: fontSizes.sm,
    color: colors.textDark,
    textAlign: 'center',
    lineHeight: 20,
    fontWeight: '600',
    marginTop: spacing.sm,
  },

  aboutActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, width: '100%' },

  aboutLinkBtn: {
    height: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  aboutLinkText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.primary },

  modalTitle: { fontSize: fontSizes.lg, fontWeight: '800', color: colors.textDark },

  modalSub: { fontSize: fontSizes.sm, color: colors.textGray, textAlign: 'center', lineHeight: 20 },

  modalClose: { marginTop: spacing.sm },

  modalCloseText: { color: colors.textGray, fontSize: fontSizes.sm, fontWeight: '600' },

  modalActions: { flexDirection: 'row', gap: spacing.md, width: '100%' },

  modalCancel: {
    flex: 1,
    height: 52,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  modalCancelText: { color: colors.primary, fontWeight: '700' },

  stepsList: { width: '100%', gap: spacing.md },

  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },

  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.rose100, alignItems: 'center', justifyContent: 'center' },

  stepNumText: { fontSize: fontSizes.xs, fontWeight: '800', color: colors.primary },

  stepText: { flex: 1, fontSize: fontSizes.sm, color: colors.textDark, lineHeight: 20 },

  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingVertical: spacing.sm },

  settingLinkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingVertical: spacing.sm },

  settingLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },

  settingLabel: { fontSize: fontSizes.sm, fontWeight: '600', color: colors.textDark },

  settingVersion: { fontSize: fontSizes.xs, color: colors.textLight, textAlign: 'center', marginTop: spacing.sm },

  deleteAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    width: '100%',
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },

  deleteAccountText: { fontSize: fontSizes.sm, fontWeight: '700', color: colors.red500 },

  deleteFieldLabel: { alignSelf: 'flex-start', fontSize: fontSizes.xs, fontWeight: '600', color: colors.textGray, width: '100%' },

  deleteInput: {
    width: '100%',
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: fontSizes.sm,
    color: colors.textDark,
    marginBottom: spacing.sm,
  },

  deleteSupportHint: { fontSize: fontSizes.xs, color: colors.textLight, textAlign: 'center' },

  versionText: { fontSize: fontSizes.xs, color: colors.textLight, fontWeight: '600' },

});
}


