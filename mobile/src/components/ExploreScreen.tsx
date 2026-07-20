import React, { useState, useEffect, useRef, useCallback } from 'react';

import {

  View, Text, TouchableOpacity, ScrollView, Modal, Switch,

  StyleSheet, TextInput, Share, Animated, Easing, Pressable, Image, BackHandler, Linking,

} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as ImagePicker from 'expo-image-picker';

import { LinearGradient } from 'expo-linear-gradient';

import {

  Menu, Compass, User, MessageSquare, LogOut,

  X, ShieldCheck, Shield, Sparkles, Bell, HelpCircle,

  Settings, Star, Info, Share2, Crown, Trash2, ChevronRight, Edit3, Camera, FileText, Mail, UserCheck,

} from 'lucide-react-native';

import { AppScreen, UserProfile, SavedChatSession, ExploreIntent } from '../types';

import { colors, spacing, radius, typography, shadows } from '../theme';

import { getGenderSuffix, getGenderLetter } from '../utils/matchUtils';

import GradientButton from './ui/GradientButton';
import AppBrandLogo from './ui/AppBrandLogo';
import InterestScrollBox from './ui/InterestScrollBox';
import InterestEditScrollBox from './ui/InterestEditScrollBox';
import AppNotice from './ui/AppNotice';
import AppDialog, { AppDialogConfig } from './ui/AppDialog';

import CoinsScreen from './CoinsScreen';

import { getCoinWallet, getDailyRewardStatus, claimDailyReward, DailyRewardStatus } from '../services/coinsApi';

import { getChatHistory } from '../services/chatHistoryService';
import { getUserOnlineStatus } from '../services/matchApi';
import { fetchBlockedUserIds, unblockUser } from '../services/socketService';
import { getLocalProfile, syncLocalProfileFromServer, saveLocalProfile } from '../services/profileStorage';
import { fetchMe, updateProfile, deleteAccount } from '../services/authApi';
import { getNotificationsEnabled, setNotificationsEnabled } from '../services/notificationService';
import {
  PRIVACY_POLICY_URL, TERMS_OF_SERVICE_URL, SUPPORT_MAILTO, SUPPORT_EMAIL, APP_VERSION,
} from '../constants/links';
import { clearAllChatHistory } from '../services/chatHistoryService';
import { clearLocalProfile } from '../services/profileStorage';
import { recordDailyStreak, streakMessage } from '../services/streakService';
import { INTEREST_OPTIONS } from '../utils/chatConstants';
import { validateProfileImage } from '../utils/mediaValidation';
import VerificationSection from './VerificationSection';



interface Props {

  userProfile: UserProfile;

  onlineCount?: number;

  unreadMap?: Record<string, number>;

  onStartSearching: () => void;

  onNavigate: (s: AppScreen) => void;

  onResumeChat: (session: SavedChatSession) => void;

  onProfileUpdate?: (profile: UserProfile) => void;

  intent?: ExploreIntent | null;

  onIntentConsumed?: () => void;

}



type Tab = 'explore' | 'profile' | 'chats';



const SIDEBAR_WIDTH = 300;



export default function ExploreScreen({
  userProfile, onlineCount = 0, unreadMap = {}, onStartSearching, onNavigate, onResumeChat,
  onProfileUpdate, intent, onIntentConsumed,
}: Props) {

  const insets = useSafeAreaInsets();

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
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [editName, setEditName] = useState(userProfile.fullName);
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
      const msg = e instanceof Error ? e.message : 'Could not delete your account. Please try again.';
      showDialog('Deletion failed', msg, 'error');
    } finally {
      setDeletingAccount(false);
    }
  };

  const [notificationsOn, setNotificationsOn] = useState(true);
  const [soundOn, setSoundOn] = useState(true);

  useEffect(() => {
    getNotificationsEnabled().then(setNotificationsOn).catch(() => {});
  }, []);

  const handleNotificationsToggle = async (value: boolean) => {
    setNotificationsOn(value); // optimistic
    const active = await setNotificationsEnabled(value);
    if (value && !active) {
      // permission denied or push unavailable (emulator / no EAS project)
      setNotificationsOn(false);
      showDialog(
        'Notifications unavailable',
        'Allow notifications in your device settings, or try again on a physical device.',
        'info',
      );
    }
  };

  const [streak, setStreak] = useState(0);

  const [chatHistory, setChatHistory] = useState<SavedChatSession[]>([]);
  const [peerOnlineMap, setPeerOnlineMap] = useState<Record<string, boolean>>({});
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());



  const slideAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;

  const foldAnim = useRef(new Animated.Value(0)).current;

  const backdropAnim = useRef(new Animated.Value(0)).current;



  const userDisplayId = userProfile.userId?.startsWith('TN-')
    ? userProfile.userId
    : userProfile.userId
      ? `${userProfile.userId}${getGenderSuffix(userProfile.gender)}`
      : `${userProfile.fullName}${getGenderSuffix(userProfile.gender)}`;



  const refreshWallet = useCallback(async () => {

    try {

      const wallet = await getCoinWallet();

      setCoins(wallet.balance);

      setHasPurchased(wallet.hasPurchased);

      setWelcomeBonusClaimed(wallet.welcomeBonusClaimed);

    } catch { /* offline */ }

  }, []);



  const refreshChats = useCallback(async () => {
    const history = await getChatHistory();
    setChatHistory(history);
    const statusEntries = await Promise.all(
      history
        .filter((s) => !s.isAiChat && s.friendId)
        .map(async (s) => {
          try {
            const online = await getUserOnlineStatus(s.friendId);
            return [s.friendId, online] as const;
          } catch {
            return [s.friendId, false] as const;
          }
        }),
    );
    setPeerOnlineMap(Object.fromEntries(statusEntries));
    try {
      const ids = await fetchBlockedUserIds();
      setBlockedIds(new Set(ids));
    } catch {
      /* keep previous blocked set */
    }
  }, []);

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
      showDialog('Unblock failed', e instanceof Error ? e.message : 'Please try again.', 'error');
    }
  }, [showDialog]);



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

    (async () => {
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
        setEditInterests(serverProfile.interests);
        setAvatarUri(serverProfile.avatarUri);
        setIsVerified(serverProfile.isVerified ?? false);
        setVerificationStatus(
          serverProfile.isVerified
            ? 'approved'
            : (serverProfile.verificationStatus ?? null),
        );
        onProfileUpdate?.(serverProfile);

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
    })();

    return () => { cancelled = true; };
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
      const msg = e instanceof Error ? e.message : 'Could not claim your daily reward. Please try again.';
      showDialog('Daily reward', msg, 'info');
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

    if (activeTab === 'chats' || activeTab === 'profile') refreshChats();

  }, [activeTab, refreshChats]);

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
        setShowEditProfileScreen(false);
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



  const handleSaveProfile = async (): Promise<boolean> => {
    const name = editName.trim();
    if (!name) {
      setProfileNotice({ message: 'Display name is required', variant: 'error' });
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
      });
      userProfile.fullName = updated.fullName;
      userProfile.interests = updated.interests;
      userProfile.age = updated.age;
      userProfile.gender = updated.gender;
      userProfile.avatarUri = updated.avatarUri;
      userProfile.isVerified = updated.isVerified;
      onProfileUpdate?.(updated);
      const uid = userProfile.id || userProfile.userId || userProfile.fullName;
      await saveLocalProfile(uid, {
        avatarUri: updated.avatarUri,
        interests: updated.interests,
        isVerified: updated.isVerified,
      });
      setEditName(updated.fullName);
      setEditInterests(updated.interests);
      if (updated.avatarUri) setAvatarUri(updated.avatarUri);
      setSavedToast(true);
      setProfileNotice({ message: 'Profile saved successfully', variant: 'success' });
      return true;
    } catch (e) {
      setProfileNotice({
        message: e instanceof Error ? e.message : 'Could not save profile. Check your connection.',
        variant: 'error',
      });
      return false;
    } finally {
      setSavingProfile(false);
    }
  };

  const pickProfilePhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showDialog('Permission needed', 'Allow photo access to set a profile picture.', 'info');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const uri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
      try {
        await validateProfileImage(uri);
        setAvatarUri(uri);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Could not use this photo.';
        showDialog('Invalid photo', msg, 'error');
      }
    }
  };

  const toggleInterest = (tag: string) => {
    setEditInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 5 ? [...prev, tag] : prev,
    );
  };



  const handleShare = async () => {

    closeSidebar();

    try {

      await Share.share({ message: 'TalkieNest — safe anonymous chats. Join me!' });

    } catch { /* cancelled */ }

  };



  const tabs: { key: Tab; label: string; icon: typeof Compass }[] = [

    { key: 'profile', label: 'Profile', icon: User },

    { key: 'explore', label: 'Nest', icon: Compass },

    { key: 'chats', label: 'Chats', icon: MessageSquare },

  ];



  const sidebarItems = [
    { icon: HelpCircle, label: 'How it Works', onPress: () => { setShowHowItWorks(true); closeSidebar(); } },
    { icon: Settings, label: 'Settings', onPress: () => { setShowSettings(true); closeSidebar(); } },
    { icon: Share2, label: 'Invite Friends', onPress: handleShare },
    { icon: Info, label: 'About TalkieNest', onPress: () => { setShowAbout(true); closeSidebar(); } },
  ];



  const foldOpacity = foldAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 0.85, 1] });



  if (showCoinsScreen) {

    return (

      <CoinsScreen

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

        <TouchableOpacity onPress={openSidebar} style={styles.headerBtn}>

          <Menu size={22} color={colors.textGray} />

        </TouchableOpacity>

        <View style={styles.headerBrand} pointerEvents="none">
          <AppBrandLogo variant="header" />
        </View>

        {!isSidebarOpen && (welcomeBonusClaimed ? (

          <TouchableOpacity onPress={() => setShowCoinsScreen(true)} style={styles.coinPill}>

            <View style={styles.coinDot} />

            <Text style={styles.coinText}>{coins.toLocaleString()}</Text>

          </TouchableOpacity>

        ) : (

          <TouchableOpacity onPress={() => setShowCoinsScreen(true)} style={styles.upgradePill}>

            <Crown size={14} color="#fff" />

            <Text style={styles.upgradeText}>Upgrade</Text>

          </TouchableOpacity>

        ))}

      </View>



      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>

        {activeTab === 'explore' && (

          <View style={styles.section}>

            <View style={styles.statsRow}>

              <TouchableOpacity
                style={[styles.statChip, dailyStatus && !dailyStatus.claimedToday && styles.statChipClaim]}
                onPress={openStreakInfo}
                activeOpacity={0.85}
              >

                <Star size={14} color={colors.orange400} />

                <Text style={styles.statText}>
                  {dailyStatus && !dailyStatus.claimedToday
                    ? `Claim +${dailyStatus.nextReward} coins`
                    : `${streak} day streak`}
                </Text>

              </TouchableOpacity>

              <View style={styles.onlinePill}>
                <View style={styles.onlineDot} />
                <Text style={styles.onlinePillText}>
                  {Math.max(onlineCount, 1).toLocaleString()} online
                </Text>
              </View>

            </View>



            <Text style={styles.sectionTitle}>Find Your Match</Text>

            <Text style={styles.sectionSub}>Someone is waiting to talk — 90 seconds, no pressure.</Text>



            <View style={[styles.matchCard, shadows.card]}>

              <View style={styles.cardGlow} />

              <View style={styles.compassWrap}>

                <View style={styles.pulseRing} />

                <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.compassCircle}>

                  <Compass size={40} color="#fff" />

                </LinearGradient>

              </View>

              <Text style={styles.cardTitle}>Enter the Nest</Text>



              <View style={styles.privacyCard}>

                <ShieldCheck size={16} color={colors.emerald400} />

                <View style={{ flex: 1 }}>

                  <Text style={styles.privacyTitle}>Safe & private by design</Text>

                  <Text style={styles.privacyItem}>• Secure ephemeral chats</Text>

                  <Text style={styles.privacyItem}>• Your identity stays protected</Text>

                  <Text style={styles.privacyItem}>• Verified real people</Text>

                  <Text style={styles.privacyItem}>• Private — chat on your terms</Text>

                </View>

              </View>



              <Text style={styles.interestBoxLabel}>Your interests</Text>
              <InterestScrollBox
                interests={userProfile.interests}
                variant="chips"
                emptyLabel="No interests selected"
                style={styles.matchInterestBox}
              />

              <GradientButton label="Start Searching" onPress={onStartSearching} style={styles.searchBtn} />

            </View>

          </View>

        )}



        {activeTab === 'profile' && (

          <View style={styles.section}>

            <View style={[styles.profileHero, shadows.card]}>

              <LinearGradient colors={[colors.white, colors.white]} style={styles.profileCover} />

              <TouchableOpacity style={styles.profileAvatarWrap} onPress={pickProfilePhoto} activeOpacity={0.85}>
                {avatarUri ? (
                  <Image source={{ uri: avatarUri }} style={styles.profileAvatarImg} />
                ) : (
                  <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.profileAvatar}>
                    <Text style={styles.profileAvatarText}>{editName.charAt(0).toUpperCase()}</Text>
                  </LinearGradient>
                )}
                <View style={styles.cameraBadge}>
                  <Camera size={12} color="#fff" />
                </View>
                <View style={styles.onlineBadge} />
              </TouchableOpacity>

              <View style={styles.nameVerifiedRow}>
                <Text style={[styles.profileName, { marginTop: 0 }]}>{editName}</Text>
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

              <Text style={styles.profileId}>{userDisplayId}</Text>

              <View style={styles.profileMetaRow}>

                <View style={styles.metaPill}><Text style={styles.metaPillText}>{userProfile.age} yrs</Text></View>

                <View style={styles.metaPill}><Text style={styles.metaPillText}>{getGenderLetter(userProfile.gender)}</Text></View>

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

              <View style={styles.profileBtnRow}>
                {!isVerified && (
                  <GradientButton
                    label={verificationStatus === 'pending' ? 'Review status' : 'Verify'}
                    onPress={() => setShowVerifyScreen(true)}
                    style={styles.profileBtnHalf}
                    textStyle={styles.profileBtnText}
                  />
                )}
                <GradientButton
                  label="Update Profile"
                  onPress={() => setShowEditProfileScreen(true)}
                  style={!isVerified ? styles.profileBtnHalf : styles.verifyProfileBtn}
                  textStyle={styles.profileBtnText}
                />
              </View>

            </View>

            {(isVerified || verificationStatus === 'pending' || verificationStatus === 'rejected') && (
              <VerificationSection
                userId={userProfile.id || userProfile.userId || userProfile.fullName}
                isVerified={isVerified}
                verificationStatus={verificationStatus}
                onSubmitted={(selfieUri) => {
                  setVerificationStatus('pending');
                  setIsVerified(false);
                  setAvatarUri(selfieUri);
                  userProfile.isVerified = false;
                  userProfile.verificationStatus = 'pending';
                  userProfile.avatarUri = selfieUri;
                  onProfileUpdate?.({ ...userProfile, isVerified: false, verificationStatus: 'pending', avatarUri: selfieUri });
                }}
              />
            )}

          </View>

        )}



        {activeTab === 'chats' && (

          <View style={styles.section}>

            <Text style={styles.sectionTitle}>Recent Chats</Text>

            {chatHistory.length === 0 ? (

              <View style={styles.emptyChats}>

                <MessageSquare size={40} color={colors.rose200} />

                <Text style={styles.emptyTitle}>No chats yet</Text>

                <Text style={styles.emptySub}>

                  Chats save automatically after you message someone. Open the Chats tab anytime to continue with a friend.

                </Text>

                <GradientButton label="Find someone now" onPress={onStartSearching} style={{ marginTop: spacing.md, width: '100%' }} />

              </View>

            ) : (

              chatHistory.map((session) => {

                const lastMsg = session.messages[session.messages.length - 1];

                const preview = lastMsg?.text?.slice(0, 60) || 'No messages';
                const unread = unreadMap[session.friendId] || 0;
                const isBlocked = !session.isAiChat && blockedIds.has(session.friendId);

                return (

                  <TouchableOpacity

                    key={session.id}

                    style={[styles.chatRow, shadows.card]}

                    onPress={() => onResumeChat(session)}

                    activeOpacity={0.85}

                  >

                    <View style={styles.chatAvatarWrap}>
                      <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.chatAvatar}>

                        <Text style={styles.chatAvatarText}>{session.friendName.charAt(0)}</Text>

                      </LinearGradient>
                      {unread > 0 && (
                        <View style={styles.chatUnreadDot}>
                          <Text style={styles.chatUnreadDotText}>{unread > 99 ? '99+' : unread}</Text>
                        </View>
                      )}
                    </View>

                    <View style={{ flex: 1 }}>

                      <View style={styles.chatRowTop}>

                        <Text style={[styles.chatName, unread > 0 && styles.chatNameUnread]}>{session.friendName}</Text>
                        {isBlocked ? (
                          <Text style={styles.chatBlockedBadge}>Blocked</Text>
                        ) : !session.isAiChat ? (
                          <View style={styles.chatOnlineRow}>
                            <View style={[
                              styles.chatOnlineDot,
                              peerOnlineMap[session.friendId] ? styles.chatOnlineDotOn : styles.chatOnlineDotOff,
                            ]} />
                            <Text style={styles.chatOnlineText}>
                              {peerOnlineMap[session.friendId] ? 'Online' : 'Offline'}
                            </Text>
                          </View>
                        ) : null}

                      </View>

                      <Text style={[styles.chatPreview, unread > 0 && styles.chatPreviewUnread]} numberOfLines={1}>
                        {isBlocked ? 'You blocked this user' : preview}
                      </Text>

                      <Text style={styles.chatDate}>

                        {new Date(session.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}

                      </Text>

                    </View>

                    {isBlocked ? (
                      <TouchableOpacity
                        style={styles.chatUnblockBtn}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          void handleUnblockFriend(session.friendId, session.friendName);
                        }}
                        hitSlop={8}
                      >
                        <UserCheck size={14} color={colors.emerald400} />
                        <Text style={styles.chatUnblockText}>Unblock</Text>
                      </TouchableOpacity>
                    ) : unread > 0 ? (
                      <View style={styles.chatRowUnreadBadge}>
                        <Text style={styles.chatRowUnreadText}>{unread > 99 ? '99+' : unread}</Text>
                      </View>
                    ) : (
                      <ChevronRight size={16} color={colors.textLight} />
                    )}

                  </TouchableOpacity>

                );

              })

            )}

          </View>

        )}

      </ScrollView>



      <View style={styles.tabBar}>

        {tabs.map(({ key, label, icon: Icon }) => {
          const chatsUnread = key === 'chats'
            ? Object.values(unreadMap).reduce((s, n) => s + (Number(n) || 0), 0)
            : 0;

          return (

          <TouchableOpacity key={key} onPress={() => setActiveTab(key)} style={styles.tabItem}>

            <View style={styles.tabIconWrap}>
              <Icon size={20} color={activeTab === key ? colors.primary : colors.textLight} />
              {chatsUnread > 0 && (
                <View style={styles.tabUnreadBadge}>
                  <Text style={styles.tabUnreadText}>{chatsUnread > 99 ? '99+' : chatsUnread}</Text>
                </View>
              )}
            </View>

            <Text style={[styles.tabLabel, activeTab === key && styles.tabLabelActive]}>{label}</Text>

          </TouchableOpacity>

          );
        })}

      </View>



      <Modal visible={showVerifyScreen} animationType="slide" onRequestClose={() => setShowVerifyScreen(false)}>
        <View style={styles.verifyScreen}>
          <View style={styles.verifyHeader}>
            <TouchableOpacity onPress={() => setShowVerifyScreen(false)} style={styles.verifyBackBtn}>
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
              onSubmitted={(selfieUri) => {
                setVerificationStatus('pending');
                setIsVerified(false);
                setAvatarUri(selfieUri);
                userProfile.isVerified = false;
                userProfile.verificationStatus = 'pending';
                userProfile.avatarUri = selfieUri;
                onProfileUpdate?.({ ...userProfile, isVerified: false, verificationStatus: 'pending', avatarUri: selfieUri });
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

      <Modal visible={showEditProfileScreen} animationType="slide" onRequestClose={() => setShowEditProfileScreen(false)}>
        <View style={styles.verifyScreen}>
          <View style={styles.verifyHeader}>
            <TouchableOpacity onPress={() => setShowEditProfileScreen(false)} style={styles.verifyBackBtn}>
              <X size={22} color={colors.textGray} />
            </TouchableOpacity>
            <Text style={styles.verifyTitle}>Update Profile</Text>
            <View style={{ width: 32 }} />
          </View>
          <ScrollView contentContainerStyle={styles.verifyBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={styles.fieldLabel}>Display Name</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              style={styles.profileInput}
              placeholderTextColor={colors.textLight}
            />

            <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>Profile Photo</Text>
            <TouchableOpacity style={styles.editPhotoRow} onPress={pickProfilePhoto} activeOpacity={0.85}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.editPhotoThumb} />
              ) : (
                <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.editPhotoThumb}>
                  <Text style={styles.editPhotoInitial}>{editName.charAt(0).toUpperCase()}</Text>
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
            />

            <GradientButton
              label={savingProfile ? 'Saving...' : 'Save Profile'}
              onPress={() => {
                void handleSaveProfile().then((ok) => {
                  if (ok) setShowEditProfileScreen(false);
                });
              }}
              disabled={savingProfile}
              style={{ marginTop: spacing.lg }}
            />

            <AppNotice
              message={profileNotice?.message || (savedToast ? 'Profile saved successfully' : '')}
              variant={profileNotice?.variant || 'success'}
              visible={!!profileNotice || savedToast}
              onHide={() => { setProfileNotice(null); setSavedToast(false); }}
              autoHideMs={2800}
            />
          </ScrollView>
        </View>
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

            <Pressable style={StyleSheet.absoluteFill} onPress={closeSidebar} />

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

              <TouchableOpacity onPress={closeSidebar} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.sidebarCloseBtn}>

                <X size={20} color={colors.textGray} />

              </TouchableOpacity>

            </View>



            <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.sidebarHero}>

              <View style={styles.sidebarAvatar}>

                <Text style={styles.sidebarAvatarText}>{userProfile.fullName.charAt(0).toUpperCase()}</Text>

              </View>

              <View style={{ flex: 1 }}>

                <Text style={styles.sidebarName}>{userProfile.fullName}</Text>

                <Text style={styles.sidebarId}>{userDisplayId}</Text>

              </View>

            </LinearGradient>



            <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={styles.sidebarScroll}>

              {sidebarItems.map((item) => (

                <TouchableOpacity key={item.label} style={styles.sidebarItem} onPress={item.onPress} activeOpacity={0.7}>

                  <View style={styles.sidebarIconWrap}>

                    <item.icon size={18} color={colors.primary} />

                  </View>

                  <Text style={styles.sidebarItemText}>{item.label}</Text>

                </TouchableOpacity>

              ))}



              <TouchableOpacity

                style={[styles.sidebarItem, styles.sidebarLogout]}

                onPress={() => { setShowLogoutModal(true); closeSidebar(); }}

                activeOpacity={0.7}

              >

                <View style={[styles.sidebarIconWrap, { backgroundColor: '#fef2f2' }]}>

                  <LogOut size={18} color={colors.red500} />

                </View>

                <Text style={[styles.sidebarItemText, { color: colors.red500 }]}>Logout</Text>

              </TouchableOpacity>

            </ScrollView>

          </Animated.View>

        </View>
      </Modal>



      <Modal visible={showHowItWorks} transparent animationType="fade">

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <HelpCircle size={28} color={colors.primary} />

            <Text style={styles.modalTitle}>How it Works</Text>

            <View style={styles.stepsList}>

              {[

                'Tap Start Searching to find someone online',

                'Chat for 90 seconds — no personal info needed',

                'If no one is online, AI chat starts automatically',

                'Choose Safe Zone to keep talking, or Skip',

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



      <Modal visible={showSettings} transparent animationType="fade">

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <Settings size={28} color={colors.primary} />

            <Text style={styles.modalTitle}>Settings</Text>

            <View style={styles.settingRow}>

              <View style={styles.settingLeft}>

                <Bell size={18} color={colors.textGray} />

                <Text style={styles.settingLabel}>Notifications</Text>

              </View>

              <Switch value={notificationsOn} onValueChange={(v) => { void handleNotificationsToggle(v); }} trackColor={{ false: '#e5e7eb', true: colors.rose200 }} thumbColor={notificationsOn ? colors.primary : '#f4f4f5'} />

            </View>

            <View style={styles.settingRow}>

              <View style={styles.settingLeft}>

                <Sparkles size={18} color={colors.textGray} />

                <Text style={styles.settingLabel}>Sound effects</Text>

              </View>

              <Switch value={soundOn} onValueChange={setSoundOn} trackColor={{ false: '#e5e7eb', true: colors.rose200 }} thumbColor={soundOn ? colors.primary : '#f4f4f5'} />

            </View>

            <TouchableOpacity
              style={styles.settingLinkRow}
              onPress={() => { void Linking.openURL(PRIVACY_POLICY_URL); }}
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
              onPress={() => { void Linking.openURL(TERMS_OF_SERVICE_URL); }}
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
              onPress={() => { void Linking.openURL(SUPPORT_MAILTO); }}
              activeOpacity={0.7}
            >
              <View style={styles.settingLeft}>
                <Mail size={18} color={colors.textGray} />
                <Text style={styles.settingLabel}>Contact Support</Text>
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

            <TouchableOpacity onPress={() => setShowSettings(false)} style={styles.modalClose}>

              <Text style={styles.modalCloseText}>Done</Text>

            </TouchableOpacity>

          </View>

        </View>

      </Modal>



      <Modal visible={showAbout} transparent animationType="fade">

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <AppBrandLogo variant="full" width={160} />

            <Text style={styles.modalSub}>

              Safe anonymous chat. No phone numbers, no email, no server-side chat storage.

              You stay in control.

            </Text>

            <Text style={styles.versionText}>Version 1.0.0</Text>

            <GradientButton label="Close" onPress={() => setShowAbout(false)} />

          </View>

        </View>

      </Modal>



      <Modal visible={showDeleteAccountModal} transparent animationType="fade">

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



      <Modal visible={showLogoutModal} transparent animationType="fade">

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



const styles = StyleSheet.create({

  root: { flex: 1, backgroundColor: colors.exploreBg },

  header: {

    minHeight: 56,
    paddingVertical: 8,
    backgroundColor: colors.white,

    borderBottomWidth: 1, borderBottomColor: '#f3f4f6',

    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',

    paddingHorizontal: spacing.lg,

  },

  headerBrand: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },

  headerBtn: { padding: 6 },

  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  logoDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },

  logoText: { fontSize: 18, fontWeight: '800', color: colors.textDark },

  coinPill: {

    flexDirection: 'row', alignItems: 'center', gap: 6,

    backgroundColor: colors.rose100, paddingHorizontal: 14, paddingVertical: 6,

    borderRadius: radius.full, borderWidth: 1, borderColor: colors.rose200,

  },

  coinDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },

  coinText: { fontSize: 12, fontWeight: '800', color: colors.primary },

  upgradePill: {

    flexDirection: 'row', alignItems: 'center', gap: 5,

    backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 7,

    borderRadius: radius.full,

  },

  upgradeText: { fontSize: 12, fontWeight: '800', color: '#fff' },

  body: { flex: 1 },

  bodyContent: { padding: spacing.lg, paddingBottom: 100 },

  section: { gap: spacing.md },

  statsRow: { flexDirection: 'row', gap: spacing.sm },

  statChip: {

    flexDirection: 'row', alignItems: 'center', gap: 6,

    backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 8,

    borderRadius: radius.full, borderWidth: 1, borderColor: '#f3f4f6',

  },

  statText: { fontSize: 12, fontWeight: '700', color: colors.textDark },

  statChipClaim: { borderWidth: 1, borderColor: colors.orange400, backgroundColor: '#fff7ed' },

  onlinePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#ecfdf5', paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: radius.full, borderWidth: 1, borderColor: '#a7f3d0',
  },

  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.emerald400 },

  onlinePillText: { fontSize: 12, fontWeight: '700', color: colors.emerald600 },

  sectionTitle: { ...typography.heading, color: colors.textDark },

  sectionSub: { fontSize: 13, color: colors.textGray, lineHeight: 18 },

  matchCard: {

    backgroundColor: colors.white, borderRadius: 32, padding: spacing.xl,

    alignItems: 'center', borderWidth: 1, borderColor: '#fff7ed', marginTop: spacing.sm, overflow: 'hidden',

  },

  cardGlow: { position: 'absolute', top: 0, right: 0, width: 96, height: 96, backgroundColor: 'rgba(255,237,213,0.4)', borderBottomLeftRadius: 96 },

  compassWrap: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },

  pulseRing: { position: 'absolute', width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(255,76,98,0.1)' },

  compassCircle: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },

  cardTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark, marginBottom: spacing.md },

  privacyCard: {

    flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start',

    backgroundColor: '#f0fdf4', padding: spacing.lg, borderRadius: radius.lg,

    borderWidth: 1, borderColor: '#bbf7d0', width: '100%', marginBottom: spacing.md,

  },

  privacyTitle: { fontSize: 13, fontWeight: '700', color: colors.textDark, marginBottom: 6 },

  privacyItem: { fontSize: 11, color: colors.textGray, lineHeight: 18 },

  interestBoxLabel: {
    fontSize: 11, fontWeight: '600', color: colors.textLight,
    alignSelf: 'center', marginBottom: 4, letterSpacing: 0.4, textTransform: 'uppercase',
  },
  matchInterestBox: { width: '100%', marginBottom: spacing.md },
  profileInterestSection: {
    width: '100%',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    alignItems: 'center',
  },
  profileInterestBox: { width: '100%' },

  tagRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },

  tag: { backgroundColor: colors.rose50, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full },

  tagText: { fontSize: 10, fontWeight: '700', color: colors.primary },

  searchBtn: { marginTop: spacing.lg, width: '100%' },

  profileHero: {

    backgroundColor: colors.white, borderRadius: radius.xl, overflow: 'hidden',

    alignItems: 'center', paddingBottom: spacing.lg,

  },

  profileCover: { width: '100%', height: 120 },

  profileAvatarWrap: { marginTop: -44, position: 'relative' },

  profileAvatar: {

    width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center',

    borderWidth: 4, borderColor: colors.white,

  },

  profileAvatarText: { fontSize: 32, fontWeight: '800', color: colors.white },
  profileAvatarImg: { width: 88, height: 88, borderRadius: 44, borderWidth: 4, borderColor: colors.white },
  cameraBadge: {
    position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.white,
  },
  interestEditRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm },
  interestEditChip: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full,
    backgroundColor: colors.exploreBg, borderWidth: 1, borderColor: colors.rose200,
  },
  interestEditChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  interestEditChipText: { fontSize: 11, fontWeight: '600', color: colors.textGray },
  interestEditChipTextActive: { color: colors.white },

  onlineBadge: {

    position: 'absolute', bottom: 4, right: 4, width: 18, height: 18,

    borderRadius: 9, backgroundColor: colors.emerald400, borderWidth: 3, borderColor: colors.white,

  },

  profileName: { fontSize: 22, fontWeight: '800', color: colors.textDark, marginTop: spacing.sm },
  nameVerifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: spacing.sm },
  profileVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.emerald400,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  profileVerifiedText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  profilePendingBadge: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  profilePendingText: { color: '#92400e', fontSize: 11, fontWeight: '800' },

  profileId: { fontSize: 13, color: colors.textGray, fontWeight: '600', marginTop: 2 },

  profileMetaRow: { flexDirection: 'row', gap: 8, marginTop: spacing.md, flexWrap: 'wrap', justifyContent: 'center' },

  metaPill: { backgroundColor: colors.exploreBg, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.full },

  streakPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },

  metaPillText: { fontSize: 11, fontWeight: '700', color: colors.textGray },

  interestScroll: { marginTop: spacing.md, maxHeight: 36 },

  interestRow: { gap: 8, paddingHorizontal: spacing.lg },

  interestChip: { backgroundColor: colors.rose50, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: colors.rose200 },

  interestChipText: { fontSize: 11, fontWeight: '700', color: colors.primary },

  profileActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg, paddingHorizontal: spacing.lg, width: '100%' },

  profileActionBtn: {

    flex: 1, backgroundColor: colors.exploreBg, borderRadius: radius.lg,

    padding: spacing.md, alignItems: 'center', gap: 4,

  },

  profileActionLabel: { fontSize: 11, color: colors.textGray, fontWeight: '600' },

  profileActionValue: { fontSize: 16, fontWeight: '800', color: colors.textDark },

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
  profileBtnText: { fontSize: 13, letterSpacing: 0.2 },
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
  editPhotoInitial: { fontSize: 22, fontWeight: '800', color: '#fff' },
  editPhotoHint: { fontSize: 13, color: colors.textGray, fontWeight: '600' },

  verifyScreen: { flex: 1, backgroundColor: colors.exploreBg },
  verifyHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg, paddingTop: spacing.xxl, paddingBottom: spacing.md,
    backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.rose200,
  },
  verifyBackBtn: { padding: 4 },
  verifyTitle: { fontSize: 17, fontWeight: '800', color: colors.textDark },
  verifyBody: { padding: spacing.lg, paddingBottom: spacing.xxl },

  editCard: { backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.xl },

  editHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.md },

  editTitle: { fontSize: 16, fontWeight: '700', color: colors.textDark },

  fieldLabel: { fontSize: 12, fontWeight: '600', color: colors.textGray, marginBottom: 6 },

  profileInput: {

    width: '100%', height: 48, backgroundColor: colors.exploreBg,

    borderRadius: radius.md, paddingHorizontal: spacing.lg, fontSize: 15, color: colors.textDark,

    borderWidth: 1, borderColor: colors.rose200,

  },

  savedToast: { color: colors.emerald600, fontWeight: '700', fontSize: 12, marginTop: spacing.sm, textAlign: 'center' },

  emptyChats: { alignItems: 'center', padding: spacing.xxl, gap: spacing.md },

  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.textDark },

  emptySub: { fontSize: 13, color: colors.textGray, textAlign: 'center', lineHeight: 20 },

  chatRow: {

    flexDirection: 'row', alignItems: 'center', gap: spacing.md,

    backgroundColor: colors.white, padding: spacing.md, borderRadius: radius.lg, marginBottom: spacing.sm,

  },

  chatAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },

  chatAvatarWrap: { position: 'relative' },

  chatUnreadDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
  },

  chatUnreadDotText: { color: '#fff', fontSize: 9, fontWeight: '800' },

  chatAvatarText: { fontSize: 16, fontWeight: '800', color: '#fff' },

  chatRowTop: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },

  chatOnlineRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  chatOnlineDot: { width: 7, height: 7, borderRadius: 4 },
  chatOnlineDotOn: { backgroundColor: colors.emerald400 },
  chatOnlineDotOff: { backgroundColor: '#9ca3af' },
  chatOnlineText: { fontSize: 10, fontWeight: '600', color: colors.textGray },
  chatBlockedBadge: {
    fontSize: 10,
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
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  chatUnblockText: { fontSize: 11, fontWeight: '700', color: colors.emerald400 },

  chatName: { fontSize: 14, fontWeight: '700', color: colors.textDark },

  chatNameUnread: { fontWeight: '800', color: colors.textDark },

  aiTag: { fontSize: 9, fontWeight: '800', color: '#6366f1', backgroundColor: '#eef2ff', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },

  chatPreview: { fontSize: 12, color: colors.textGray, marginTop: 2 },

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

  chatRowUnreadText: { color: '#fff', fontSize: 11, fontWeight: '800' },

  chatDate: { fontSize: 10, color: colors.textLight, marginTop: 2 },

  deleteBtn: { padding: 4 },

  tabBar: {

    flexDirection: 'row', backgroundColor: colors.white,

    borderTopWidth: 1, borderTopColor: '#f3f4f6',

    paddingBottom: spacing.md, paddingTop: spacing.sm,

  },

  tabItem: { flex: 1, alignItems: 'center', gap: 4 },

  tabIconWrap: { position: 'relative', width: 28, height: 22, alignItems: 'center', justifyContent: 'center' },

  tabUnreadBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  tabUnreadText: { color: '#fff', fontSize: 9, fontWeight: '800' },

  tabLabel: { fontSize: 10, fontWeight: '600', color: colors.textLight },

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

    backgroundColor: colors.white, paddingHorizontal: spacing.lg,

    paddingBottom: spacing.lg,

    shadowColor: '#0f172a', shadowOffset: { width: 8, height: 0 },

    shadowOpacity: 0.22, shadowRadius: 24, elevation: 24,

    borderTopRightRadius: 20, borderBottomRightRadius: 20,

  },

  sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },

  sidebarTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark },

  sidebarCloseBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#f3f4f6', alignItems: 'center', justifyContent: 'center' },

  sidebarHero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, marginBottom: spacing.lg },

  sidebarAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },

  sidebarAvatarText: { color: colors.white, fontWeight: '800', fontSize: 18 },

  sidebarName: { fontSize: 16, fontWeight: '700', color: colors.white },

  sidebarId: { fontSize: 11, color: 'rgba(255,255,255,0.85)', marginTop: 2 },

  sidebarScroll: { paddingBottom: spacing.xl },

  sidebarItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, paddingHorizontal: 4, borderRadius: radius.md },

  sidebarIconWrap: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.rose50, alignItems: 'center', justifyContent: 'center' },

  sidebarItemText: { fontSize: 15, fontWeight: '600', color: colors.textDark, flex: 1 },

  sidebarLogout: { marginTop: spacing.md, borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: spacing.md },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },

  modalCard: { backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.xl, width: '100%', maxWidth: 360, alignItems: 'center', gap: spacing.md },

  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark },

  modalSub: { fontSize: 13, color: colors.textGray, textAlign: 'center', lineHeight: 20 },

  modalClose: { marginTop: spacing.sm },

  modalCloseText: { color: colors.textGray, fontSize: 14, fontWeight: '600' },

  modalActions: { flexDirection: 'row', gap: spacing.md, width: '100%' },

  modalCancel: { flex: 1, height: 48, backgroundColor: '#f3f4f6', borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },

  modalCancelText: { color: colors.textGray, fontWeight: '700' },

  stepsList: { width: '100%', gap: spacing.md },

  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },

  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.rose100, alignItems: 'center', justifyContent: 'center' },

  stepNumText: { fontSize: 12, fontWeight: '800', color: colors.primary },

  stepText: { flex: 1, fontSize: 13, color: colors.textDark, lineHeight: 20 },

  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingVertical: spacing.sm },

  settingLinkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', paddingVertical: spacing.sm },

  settingLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },

  settingLabel: { fontSize: 14, fontWeight: '600', color: colors.textDark },

  settingVersion: { fontSize: 11, color: colors.textLight, textAlign: 'center', marginTop: spacing.sm },

  deleteAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    width: '100%',
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    paddingTop: spacing.md,
  },

  deleteAccountText: { fontSize: 14, fontWeight: '700', color: colors.red500 },

  deleteFieldLabel: { alignSelf: 'flex-start', fontSize: 12, fontWeight: '600', color: colors.textGray, width: '100%' },

  deleteInput: {
    width: '100%',
    height: 44,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 14,
    color: colors.textDark,
    marginBottom: spacing.sm,
  },

  deleteSupportHint: { fontSize: 11, color: colors.textLight, textAlign: 'center' },

  versionText: { fontSize: 11, color: colors.textLight, fontWeight: '600' },

});

