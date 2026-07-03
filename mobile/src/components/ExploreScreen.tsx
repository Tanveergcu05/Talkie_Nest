import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, Modal,
  StyleSheet, TextInput, Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Menu, Heart, Compass, User, MessageSquare, LogOut,
  X, Coins, Wallet, ShieldCheck, Sparkles,
} from 'lucide-react-native';
import { AppScreen, UserProfile } from '../types';
import { colors, spacing, radius, typography, shadows } from '../theme';
import { getGenderSuffix } from '../utils/matchUtils';
import GradientButton from './ui/GradientButton';

interface Props {
  userProfile: UserProfile;
  onStartSearching: () => void;
  onNavigate: (s: AppScreen) => void;
}

type Tab = 'explore' | 'profile' | 'chats';

export default function ExploreScreen({ userProfile, onStartSearching, onNavigate }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>('explore');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [coins, setCoins] = useState(420);
  const [showCoinModal, setShowCoinModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [editName, setEditName] = useState(userProfile.fullName);
  const [savedToast, setSavedToast] = useState(false);

  const userDisplayId = `${userProfile.fullName}${getGenderSuffix(userProfile.gender)}`;

  const handleSaveProfile = () => {
    userProfile.fullName = editName;
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const tabs: { key: Tab; label: string; icon: typeof Compass }[] = [
    { key: 'explore', label: 'Explore', icon: Compass },
    { key: 'profile', label: 'Profile', icon: User },
    { key: 'chats', label: 'Chats', icon: MessageSquare },
  ];

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => setIsSidebarOpen(true)} style={styles.headerBtn}>
          <Menu size={22} color={colors.textGray} />
        </TouchableOpacity>
        <View style={styles.logoRow}>
          <View style={styles.logoDot}>
            <Heart size={14} color="#fff" fill="#fff" />
          </View>
          <Text style={styles.logoText}>TalkieNest</Text>
        </View>
        <TouchableOpacity onPress={() => setShowCoinModal(true)} style={styles.coinPill}>
          <View style={styles.coinDot} />
          <Text style={styles.coinText}>{coins}</Text>
        </TouchableOpacity>
      </View>

      {/* Body */}
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
        {activeTab === 'explore' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Find Your Match</Text>
            <Text style={styles.sectionSub}>1,350 people are ready to talk!</Text>

            <View style={[styles.matchCard, shadows.card]}>
              <View style={styles.cardGlow} />
              <View style={styles.compassWrap}>
                <View style={styles.pulseRing} />
                <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.compassCircle}>
                  <Compass size={40} color="#fff" />
                  <View style={styles.onlineDot} />
                </LinearGradient>
              </View>
              <Text style={styles.cardTitle}>Enter the Nest</Text>
              <Text style={styles.cardSub}>
                Instant connection with someone who shares your interests. 90 seconds to decide: Safe or Skip.
              </Text>
              <View style={styles.tagRow}>
                {userProfile.interests.map((tag) => (
                  <View key={tag} style={styles.tag}>
                    <Text style={styles.tagText}>{tag}</Text>
                  </View>
                ))}
              </View>
              <GradientButton label="Start Searching" onPress={onStartSearching} style={styles.searchBtn} />
            </View>

            <View style={styles.tipCard}>
              <ShieldCheck size={18} color={colors.emerald400} />
              <View style={{ flex: 1 }}>
                <Text style={styles.tipTitle}>Ghost Protocol Active</Text>
                <Text style={styles.tipSub}>No digits. No saved history. Ephemeral by design.</Text>
              </View>
            </View>
          </View>
        )}

        {activeTab === 'profile' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Your Ghost Identity</Text>
            <View style={[styles.profileCard, shadows.card]}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{editName.charAt(0).toUpperCase()}</Text>
              </View>
              <Text style={styles.displayId}>{userDisplayId}</Text>
              <Text style={styles.profileMeta}>{userProfile.age} • {userProfile.gender}</Text>

              <Text style={styles.fieldLabel}>Display Name</Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                style={styles.profileInput}
                placeholderTextColor={colors.textLight}
              />
              <GradientButton label="Save Profile" onPress={handleSaveProfile} style={{ marginTop: spacing.md }} />
              {savedToast && <Text style={styles.savedToast}>✓ Profile saved!</Text>}
            </View>
          </View>
        )}

        {activeTab === 'chats' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Chats</Text>
            <View style={styles.emptyChats}>
              <MessageSquare size={40} color={colors.rose200} />
              <Text style={styles.emptyTitle}>No saved chats</Text>
              <Text style={styles.emptySub}>Ephemeral by design — connections vanish after 90 seconds unless you enter the Safe Zone.</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Bottom tabs */}
      <View style={styles.tabBar}>
        {tabs.map(({ key, label, icon: Icon }) => (
          <TouchableOpacity key={key} onPress={() => setActiveTab(key)} style={styles.tabItem}>
            <Icon size={20} color={activeTab === key ? colors.primary : colors.textLight} />
            <Text style={[styles.tabLabel, activeTab === key && styles.tabLabelActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Sidebar */}
      <Modal visible={isSidebarOpen} transparent animationType="slide">
        <View style={styles.sidebarOverlay}>
          <TouchableOpacity style={styles.sidebarBackdrop} onPress={() => setIsSidebarOpen(false)} />
          <View style={styles.sidebar}>
            <View style={styles.sidebarHeader}>
              <Text style={styles.sidebarTitle}>Menu</Text>
              <TouchableOpacity onPress={() => setIsSidebarOpen(false)}>
                <X size={22} color={colors.textGray} />
              </TouchableOpacity>
            </View>
            <View style={styles.sidebarUser}>
              <Text style={styles.sidebarName}>{userProfile.fullName}</Text>
              <Text style={styles.sidebarId}>{userDisplayId}</Text>
            </View>
            <TouchableOpacity style={styles.sidebarItem} onPress={() => { setShowCoinModal(true); setIsSidebarOpen(false); }}>
              <Wallet size={18} color={colors.primary} />
              <Text style={styles.sidebarItemText}>Sikka Wallet ({coins})</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sidebarItem} onPress={() => { setShowLogoutModal(true); setIsSidebarOpen(false); }}>
              <LogOut size={18} color={colors.red500} />
              <Text style={[styles.sidebarItemText, { color: colors.red500 }]}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Coin modal */}
      <Modal visible={showCoinModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <LinearGradient colors={[colors.yellow400, colors.orange400]} style={styles.modalIcon}>
              <Coins size={28} color="#fff" />
            </LinearGradient>
            <Text style={styles.modalTitle}>Sikka Wallet</Text>
            <Text style={styles.modalSub}>Load coins for premium ephemeral tools</Text>
            <View style={styles.balanceRow}>
              <Sparkles size={16} color={colors.primary} />
              <Text style={styles.balanceText}>{coins} Sikka</Text>
            </View>
            <GradientButton
              label="Load +500 Sikka"
              onPress={() => { setCoins((p) => p + 500); Alert.alert('Loaded!', '💰 +500 Sikka added to wallet.'); }}
            />
            <TouchableOpacity onPress={() => setShowCoinModal(false)} style={styles.modalClose}>
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Logout modal */}
      <Modal visible={showLogoutModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <LogOut size={28} color={colors.red400} />
            <Text style={styles.modalTitle}>Logout?</Text>
            <Text style={styles.modalSub}>Your ghost identity will be cleared from this device.</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setShowLogoutModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <GradientButton
                label="Logout"
                onPress={() => { setShowLogoutModal(false); onNavigate(AppScreen.WELCOME); }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.exploreBg },
  header: {
    height: 56, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: '#f3f4f6',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  headerBtn: { padding: 6 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoDot: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  logoText: { fontSize: 18, fontWeight: '800', color: colors.textDark },
  coinPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.rose100, paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: radius.full, borderWidth: 1, borderColor: colors.rose200,
  },
  coinDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  coinText: { fontSize: 12, fontWeight: '800', color: colors.primary },
  body: { flex: 1 },
  bodyContent: { padding: spacing.lg, paddingBottom: 100 },
  section: { gap: spacing.md },
  sectionTitle: { ...typography.heading, color: colors.textDark },
  sectionSub: { fontSize: 12, color: colors.textGray },
  matchCard: {
    backgroundColor: colors.white, borderRadius: 32, padding: spacing.xl,
    alignItems: 'center', borderWidth: 1, borderColor: '#fff7ed', marginTop: spacing.sm,
    overflow: 'hidden',
  },
  cardGlow: {
    position: 'absolute', top: 0, right: 0, width: 96, height: 96,
    backgroundColor: 'rgba(255,237,213,0.4)', borderBottomLeftRadius: 96,
  },
  compassWrap: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  pulseRing: {
    position: 'absolute', width: 110, height: 110, borderRadius: 55,
    backgroundColor: 'rgba(255,76,98,0.1)',
  },
  compassCircle: {
    width: 80, height: 80, borderRadius: 40,
    alignItems: 'center', justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute', bottom: 2, right: 2, width: 16, height: 16,
    borderRadius: 8, backgroundColor: colors.emerald400, borderWidth: 2, borderColor: colors.white,
  },
  cardTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark },
  cardSub: { fontSize: 12, color: colors.textGray, textAlign: 'center', lineHeight: 18, marginTop: 8, maxWidth: 280 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: spacing.md },
  tag: { backgroundColor: colors.rose50, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full },
  tagText: { fontSize: 10, fontWeight: '700', color: colors.primary },
  searchBtn: { marginTop: spacing.lg, width: '100%' },
  tipCard: {
    flexDirection: 'row', gap: spacing.md, alignItems: 'center',
    backgroundColor: colors.white, padding: spacing.lg, borderRadius: radius.lg,
    borderWidth: 1, borderColor: '#ecfdf5',
  },
  tipTitle: { fontSize: 13, fontWeight: '700', color: colors.textDark },
  tipSub: { fontSize: 11, color: colors.textGray, marginTop: 2 },
  profileCard: {
    backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.xl,
    alignItems: 'center', marginTop: spacing.sm,
  },
  avatarCircle: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 28, fontWeight: '800', color: colors.white },
  displayId: { fontSize: 14, fontWeight: '700', color: colors.textDark, marginTop: spacing.md },
  profileMeta: { fontSize: 12, color: colors.textGray, marginTop: 4 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: colors.textGray, alignSelf: 'flex-start', marginTop: spacing.lg, marginBottom: 6 },
  profileInput: {
    width: '100%', height: 48, backgroundColor: colors.exploreBg,
    borderRadius: radius.md, paddingHorizontal: spacing.lg, fontSize: 15, color: colors.textDark,
    borderWidth: 1, borderColor: colors.rose200,
  },
  savedToast: { color: colors.emerald600, fontWeight: '700', fontSize: 12, marginTop: spacing.sm },
  emptyChats: { alignItems: 'center', padding: spacing.xxl, gap: spacing.md },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.textDark },
  emptySub: { fontSize: 12, color: colors.textGray, textAlign: 'center', lineHeight: 18 },
  tabBar: {
    flexDirection: 'row', backgroundColor: colors.white,
    borderTopWidth: 1, borderTopColor: '#f3f4f6',
    paddingBottom: spacing.md, paddingTop: spacing.sm,
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 4 },
  tabLabel: { fontSize: 10, fontWeight: '600', color: colors.textLight },
  tabLabelActive: { color: colors.primary },
  sidebarOverlay: { flex: 1, flexDirection: 'row' },
  sidebarBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sidebar: {
    width: 280, backgroundColor: colors.white, padding: spacing.xl,
    paddingTop: spacing.xxl,
  },
  sidebarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xl },
  sidebarTitle: { fontSize: 18, fontWeight: '800', color: colors.textDark },
  sidebarUser: { marginBottom: spacing.xl, paddingBottom: spacing.lg, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  sidebarName: { fontSize: 16, fontWeight: '700', color: colors.textDark },
  sidebarId: { fontSize: 11, color: colors.textGray, marginTop: 4 },
  sidebarItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  sidebarItemText: { fontSize: 14, fontWeight: '600', color: colors.textDark },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  modalCard: {
    backgroundColor: colors.white, borderRadius: radius.xl, padding: spacing.xl,
    width: '100%', maxWidth: 360, alignItems: 'center', gap: spacing.md,
  },
  modalIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.textDark },
  modalSub: { fontSize: 12, color: colors.textGray, textAlign: 'center', lineHeight: 18 },
  balanceRow: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.rose50, padding: spacing.md, borderRadius: radius.md, width: '100%', justifyContent: 'center' },
  balanceText: { fontSize: 16, fontWeight: '800', color: colors.primary },
  modalClose: { marginTop: spacing.sm },
  modalCloseText: { color: colors.textGray, fontSize: 13 },
  modalActions: { flexDirection: 'row', gap: spacing.md, width: '100%' },
  modalCancel: { flex: 1, height: 48, backgroundColor: '#f3f4f6', borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  modalCancelText: { color: colors.textGray, fontWeight: '700' },
});
