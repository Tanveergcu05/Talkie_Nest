import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

import {
  View,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Modal, Image,
  BackHandler, KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Text, TextInput } from './ui/AppText';
import { strings, genderLabel } from '../i18n/strings';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as ImagePicker from 'expo-image-picker';
import { launchGallerySafely, launchCameraSafely } from '../utils/pickImage';

import { LinearGradient } from 'expo-linear-gradient';

import {
  Menu, Compass, User, MessageSquare, X, ShieldCheck, Sparkles, HelpCircle,
  Settings, Star, Info, Share2, Edit3, Lock, EyeOff, VenetianMask,
} from 'lucide-react-native';

import { AppScreen, UserProfile, SavedChatSession, ExploreIntent } from '../types';

import { spacing, cardShadow, MAX_FONT_SCALE_TIGHT } from '../theme';

import { useAppTheme } from '../context/ThemeContext';

import { getGenderSuffix } from '../utils/matchUtils';

import GradientButton from './ui/GradientButton';
import ExploreBannerAd from './ui/ExploreBannerAd';
import AppBrandLogo from './ui/AppBrandLogo';
import InterestScrollBox from './ui/InterestScrollBox';
import InterestEditScrollBox from './ui/InterestEditScrollBox';
import AppNotice from './ui/AppNotice';
import { ChatListSkeleton, ProfileSkeleton } from './ui/Skeleton';
import AppDialog, { AppDialogConfig } from './ui/AppDialog';
import { showAppDialog } from '../services/dialogService';

import CoinsScreen from './CoinsScreen';
import InviteFriendsScreen from './InviteFriendsScreen';

import { getCoinWallet, getDailyRewardStatus, claimDailyReward, DailyRewardStatus } from '../services/coinsApi';

import {
  getChatHistory, deleteChatSession,
} from '../services/chatHistoryService';
import { mediaUrl } from '../utils/mediaUrl';
import { getUsersOnlineStatus } from '../services/matchApi';
import { fetchBlockedUserIds, unblockUser } from '../services/socketService';
import { getLocalProfile, unsentPhoto, syncLocalProfileFromServer, saveLocalProfile } from '../services/profileStorage';
import { fetchMe, updateProfile } from '../services/authApi';
import { recordDailyStreak, streakMessage } from '../services/streakService';
import { INTEREST_OPTIONS } from '../utils/chatConstants';
import { validateProfileImage } from '../utils/mediaValidation';
import { sanitizeTalkieIdInput, validateTalkieId } from '../utils/talkieIdPolicy';
import { toUserMessage } from '../utils/userFacingError';
import VerificationSection from './VerificationSection';
import ChatRequestsList from './ChatRequestsList';
import AboutModal from './explore/AboutModal';
import ChatRow from './explore/ChatRow';
import HowItWorksModal from './explore/HowItWorksModal';
import { onlineRange } from '../utils/onlineRange';
import LogoutModal from './explore/LogoutModal';
import SettingsModal from './explore/SettingsModal';
import Sidebar, { type SidebarHandle, type SidebarItem } from './explore/Sidebar';
import TalkieIdSearch from './explore/TalkieIdSearch';
import { createStyles } from './explore/styles';

interface Props {

  userProfile: UserProfile;

  onlineCount?: number;

  unreadMap?: Record<string, number>;
  /** Changes when the saved chats changed. */
  chatsVersion?: number;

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

const chatSessionKey = (session: SavedChatSession) => session.id;

export default function ExploreScreen({
  userProfile, onlineCount = 0, unreadMap = {}, chatsVersion = 0, onStartSearching, onNavigate, onResumeChat,
  onChatDeleted, onOpenPeerChat, onProfileUpdate, intent, onIntentConsumed,
}: Props) {

  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const cardShadowStyle = cardShadow(isDark);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [activeTab, setActiveTab] = useState<Tab>('explore');

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [coins, setCoins] = useState(userProfile.coinsBalance ?? 0);

  const [welcomeBonusClaimed, setWelcomeBonusClaimed] = useState(userProfile.welcomeBonusClaimed ?? false);

  const [showCoinsScreen, setShowCoinsScreen] = useState(false);
  const [showInvites, setShowInvites] = useState(false);

  const [showLogoutModal, setShowLogoutModal] = useState(false);

  const [showHowItWorks, setShowHowItWorks] = useState(false);

  const [showAbout, setShowAbout] = useState(false);

  const [showSettings, setShowSettings] = useState(false);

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

  const [streak, setStreak] = useState(0);

  const [chatHistory, setChatHistory] = useState<SavedChatSession[]>([]);
  // false until local chat history is read once — shows skeleton rows instead of an empty list
  const [chatsLoaded, setChatsLoaded] = useState(false);
  // true while /me loads on mount — Profile tab shows a skeleton
  const [profileLoading, setProfileLoading] = useState(true);
  const [peerOnlineMap, setPeerOnlineMap] = useState<Record<string, boolean>>({});
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  /** After ~2s long-press, show trash on this chat row */
  const [deleteReadyId, setDeleteReadyId] = useState<string | null>(null);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const claimingDailyRef = useRef(false);
  const presenceFetchedAtRef = useRef(0);
  const presenceRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sidebarRef = useRef<SidebarHandle>(null);
  const openSidebar = () => sidebarRef.current?.open();
  const closeSidebar = () => sidebarRef.current?.close();

  const userDisplayId = userProfile.userId
    || `${userProfile.fullName}${getGenderSuffix(userProfile.gender)}`;

  const refreshWallet = useCallback(async () => {

    try {

      const wallet = await getCoinWallet();

      setCoins(wallet.balance);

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

  useEffect(() => {
    if (!intent) return;
    if (intent.tab) setActiveTab(intent.tab);
    if (intent.openCoins) setShowCoinsScreen(true);
    if (intent.openInvites) setShowInvites(true);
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
          const resolvedAvatar = serverProfile.avatarUri || unsentPhoto(local);
          setAvatarUri(resolvedAvatar);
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
    // A new message, or a waiting one that was sent, also changes the list.
  }, [activeTab, scheduleRefreshChats, unreadMap, chatsVersion]);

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
      if (showInvites) {
        setShowInvites(false);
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
    showInvites,
    showLogoutModal,
    showHowItWorks,
    showAbout,
    showSettings,
    showVerifyScreen,
    showEditProfileScreen,
    isSidebarOpen,
    activeTab,
  ]);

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

  const tabs: { key: Tab; label: string; icon: typeof Compass }[] = [

    { key: 'explore', label: strings.tabs.nest, icon: Compass },

    { key: 'chats', label: strings.tabs.chats, icon: MessageSquare },

    { key: 'profile', label: strings.tabs.profile, icon: User },

  ];

  const sidebarItems: SidebarItem[] = [
    { icon: HelpCircle, label: 'How it Works', onPress: () => { setShowHowItWorks(true); closeSidebar(); } },
    { icon: Settings, label: 'Settings', onPress: () => { setShowSettings(true); closeSidebar(); } },
    {
      icon: Sparkles,
      label: 'Coins',
      onPress: () => { setShowCoinsScreen(true); closeSidebar(); },
      value: coins.toLocaleString(),
    },
    { icon: Share2, label: 'Invite Friends', onPress: () => { setShowInvites(true); closeSidebar(); } },
    { icon: Info, label: 'About TalkieNest', onPress: () => { setShowAbout(true); closeSidebar(); } },
  ];

  if (showInvites) {
    return <InviteFriendsScreen onClose={() => { setShowInvites(false); refreshWallet(); }} />;
  }

  if (showCoinsScreen) {

    return (

      <CoinsScreen

        userId={userProfile.id ?? ''}

        onClose={() => { setShowCoinsScreen(false); refreshWallet(); }}

        onWalletUpdate={(w) => {
          setCoins(w.balance);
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
              <Text style={styles.sectionTitle}>Find by Talkie ID</Text>
              <Text style={styles.sectionSub}>Type a Talkie ID to send a chat request.</Text>
              <TalkieIdSearch
                coins={coins}
                onBalance={setCoins}
                onWalletChanged={() => { void refreshWallet(); }}
                onOpenPeerChat={onOpenPeerChat}
                showDialog={showDialog}
              />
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
          renderItem={({ item: session }) => (
            <ChatRow
              session={session}
              unread={unreadMap[session.friendId] || 0}
              isBlocked={!session.isAiChat && blockedIds.has(session.friendId)}
              isOnline={!session.isAiChat && !!peerOnlineMap[session.friendId]}
              rowOpen={deleteReadyId === session.id}
              onOpenChange={(open) => setDeleteReadyId(open ? session.id : null)}
              onOpenChat={onResumeChat}
              onDelete={confirmDeleteChat}
              onUnblock={handleUnblockFriend}
            />
          )}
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
                <View style={styles.onlinePill} accessibilityLabel={`${onlineRange(onlineCount)} online now`.trim()}>
                  <View style={styles.onlineDot} />
                  <Text style={styles.onlinePillText}>{`${onlineRange(onlineCount)} online`.trim().replace(/^o/, 'O')}</Text>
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
                accessibilityLabel="Safe and private: chats stay private, your phone number stays hidden, chat anonymously"
              >
                <View style={styles.privacyChip}>
                  <Lock size={14} color={colors.emerald600} />
                  <Text style={styles.privacyChipText} numberOfLines={2}>Private chats</Text>
                </View>
                <View style={styles.privacyChip}>
                  <EyeOff size={14} color={colors.emerald600} />
                  <Text style={styles.privacyChipText} numberOfLines={2}>Number hidden</Text>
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
                      <Image source={{ uri: mediaUrl(avatarUri) }} style={styles.profileAvatarImg} />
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
          <ScrollView contentContainerStyle={[styles.verifyBody, { paddingBottom: insets.bottom + spacing.xxl }]} showsVerticalScrollIndicator={false}>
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
            contentContainerStyle={[styles.editProfileBodyContent, { paddingBottom: insets.bottom + spacing.xl }]}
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
                <Image source={{ uri: mediaUrl(avatarUri) }} style={styles.editPhotoThumb} />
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
      <Sidebar
        ref={sidebarRef}
        userProfile={userProfile}
        displayId={userDisplayId}
        avatarUri={avatarUri}
        items={sidebarItems}
        onOpenChange={setIsSidebarOpen}
        onOpenProfile={() => setActiveTab('profile')}
        onLogout={() => setShowLogoutModal(true)}
      />
      <HowItWorksModal visible={showHowItWorks} onClose={() => setShowHowItWorks(false)} />
      <SettingsModal
        visible={showSettings}
        userId={userProfile.id}
        onClose={() => setShowSettings(false)}
        onAccountDeleted={() => {
          setShowSettings(false);
          onNavigate(AppScreen.WELCOME);
        }}
        showDialog={showDialog}
      />
      <AboutModal visible={showAbout} onClose={() => setShowAbout(false)} />
      <LogoutModal
        visible={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onLogout={() => { setShowLogoutModal(false); onNavigate(AppScreen.WELCOME); }}
      />
      <AppDialog {...dialog} />
    </View>
  );
}
