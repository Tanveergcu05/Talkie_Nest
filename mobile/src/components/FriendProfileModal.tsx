import React, { useState } from 'react';
import {
  View, Text, Modal, TouchableOpacity, ScrollView, Image, StyleSheet,
  Pressable, ActivityIndicator,
} from 'react-native';
import { X, ShieldCheck, Ban, UserCheck } from 'lucide-react-native';
import { PublicUserProfile } from '../types';
import { colors, spacing, radius } from '../theme';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../theme/chatThemes';
import InterestScrollBox from './ui/InterestScrollBox';
import { getGenderLetter } from '../utils/matchUtils';

interface Props {
  visible: boolean;
  profile: PublicUserProfile | null;
  loading?: boolean;
  peerOnline?: boolean;
  theme?: ChatTheme;
  onClose: () => void;
  /** Show Block / Unblock for real peers (not AI). */
  showBlockActions?: boolean;
  isBlockedByMe?: boolean;
  onBlock?: () => void;
  onUnblock?: () => void;
}

export default function FriendProfileModal({
  visible,
  profile,
  loading,
  peerOnline,
  theme = DEFAULT_CHAT_THEME,
  onClose,
  showBlockActions,
  isBlockedByMe,
  onBlock,
  onUnblock,
}: Props) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const isDark = theme.mode === 'dark';

  React.useEffect(() => {
    if (visible) setAvatarFailed(false);
  }, [visible, profile?.avatarUri]);

  if (!profile) return null;

  const showAvatar = !!profile.avatarUri && !avatarFailed;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[
            styles.card,
            {
              backgroundColor: isDark ? theme.header : colors.white,
              borderColor: isDark ? theme.border : 'transparent',
              borderTopWidth: isDark ? 1 : 0,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close profile"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <X size={22} color={theme.mutedText} />
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={styles.avatarWrap}>
              {showAvatar ? (
                <Image
                  source={{ uri: profile.avatarUri }}
                  style={styles.avatar}
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <View style={[
                  styles.avatarFallback,
                  isDark && { backgroundColor: theme.peerBubble },
                ]}>
                  <Text style={styles.avatarLetter}>
                    {(profile.displayName || '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
              {loading && (
                <View style={styles.avatarLoading}>
                  <ActivityIndicator size="small" color={colors.primary} />
                </View>
              )}
              {peerOnline === true && (
                <View style={[
                  styles.avatarOnlineBadge,
                  { borderColor: isDark ? theme.header : colors.white },
                ]} />
              )}
            </View>

            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: theme.titleText }]}>{profile.displayName}</Text>
              {peerOnline !== undefined && (
                <Text style={[styles.onlineText, peerOnline ? styles.onlineOnText : styles.onlineOffText]}>
                  {peerOnline ? 'Online' : 'Offline'}
                </Text>
              )}
              {profile.isVerified && (
                <View style={styles.verifiedBadge}>
                  <ShieldCheck size={12} color="#fff" />
                  <Text style={styles.verifiedText}>Verified</Text>
                </View>
              )}
            </View>

            <Text style={[styles.userId, { color: theme.mutedText }]}>{profile.userId}</Text>

            <View style={styles.metaRow}>
              <View style={[styles.metaPill, isDark && { backgroundColor: theme.peerBubble }]}>
                <Text style={[styles.metaText, { color: theme.mutedText }]}>{profile.age} yrs</Text>
              </View>
              <View style={[styles.metaPill, isDark && { backgroundColor: theme.peerBubble }]}>
                <Text style={[styles.metaText, { color: theme.mutedText }]}>
                  {getGenderLetter(profile.gender)}
                </Text>
              </View>
            </View>

            <Text style={[styles.sectionLabel, { color: theme.mutedText }]}>Interests</Text>
            <InterestScrollBox interests={profile.interests} variant="bare" style={styles.interestBox} />

            {showBlockActions && (
              <View style={styles.actions}>
                {isBlockedByMe ? (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.unblockBtn]}
                    onPress={onUnblock}
                    activeOpacity={0.85}
                  >
                    <UserCheck size={16} color={colors.emerald400} />
                    <Text style={[styles.actionText, styles.unblockText]}>Unblock</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.blockBtn, isDark && { backgroundColor: 'rgba(248,113,113,0.12)', borderColor: 'rgba(248,113,113,0.35)' }]}
                    onPress={onBlock}
                    activeOpacity={0.85}
                  >
                    <Ban size={16} color={colors.red400} />
                    <Text style={[styles.actionText, styles.blockText]}>Block</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  card: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '85%',
    paddingTop: spacing.lg,
  },
  closeBtn: { position: 'absolute', top: spacing.md, right: spacing.lg, zIndex: 2 },
  content: { alignItems: 'center', padding: spacing.xl, paddingTop: spacing.md },
  avatarWrap: {
    position: 'relative',
    width: 96,
    height: 96,
    marginBottom: spacing.md,
  },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarFallback: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: colors.rose100,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarLetter: { fontSize: 36, fontWeight: '800', color: colors.primary },
  avatarLoading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 48,
  },
  avatarOnlineBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.emerald400,
    borderWidth: 2.5,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  name: { fontSize: 22, fontWeight: '800' },
  onlineText: { fontSize: 11, fontWeight: '700' },
  onlineOnText: { color: colors.emerald400 },
  onlineOffText: { color: '#9ca3af' },
  verifiedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.emerald400, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full,
  },
  verifiedText: { fontSize: 11, fontWeight: '700', color: '#fff' },
  userId: { fontSize: 13, marginTop: 4, marginBottom: spacing.md },
  metaRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  metaPill: {
    backgroundColor: colors.rose50, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full,
  },
  metaText: { fontSize: 12, fontWeight: '600' },
  sectionLabel: {
    alignSelf: 'flex-start', fontSize: 12, fontWeight: '700', marginBottom: spacing.sm,
  },
  interestBox: { alignSelf: 'stretch', marginBottom: spacing.sm },
  actions: { alignSelf: 'stretch', marginTop: spacing.lg },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: radius.full,
    borderWidth: 1.5,
  },
  blockBtn: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
  unblockBtn: { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  actionText: { fontSize: 14, fontWeight: '700' },
  blockText: { color: colors.red400 },
  unblockText: { color: colors.emerald400 },
});
