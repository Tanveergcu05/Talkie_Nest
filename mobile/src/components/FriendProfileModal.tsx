import React from 'react';
import {
  View, Text, Modal, TouchableOpacity, ScrollView, Image, StyleSheet,
} from 'react-native';
import { X, ShieldCheck, Ban, UserCheck } from 'lucide-react-native';
import { PublicUserProfile } from '../types';
import { colors, spacing, radius } from '../theme';
import InterestScrollBox from './ui/InterestScrollBox';
import { getGenderLetter } from '../utils/matchUtils';

interface Props {
  visible: boolean;
  profile: PublicUserProfile | null;
  peerOnline?: boolean;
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
  peerOnline,
  onClose,
  showBlockActions,
  isBlockedByMe,
  onBlock,
  onUnblock,
}: Props) {
  if (!profile) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <X size={22} color={colors.textGray} />
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {profile.avatarUri ? (
              <Image source={{ uri: profile.avatarUri }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarFallback}>
                <Text style={styles.avatarLetter}>{profile.displayName.charAt(0).toUpperCase()}</Text>
              </View>
            )}

            <View style={styles.nameRow}>
              <Text style={styles.name}>{profile.displayName}</Text>
              {peerOnline !== undefined && (
                <View style={styles.onlineRow}>
                  <View style={[styles.onlineDot, peerOnline ? styles.onlineOn : styles.onlineOff]} />
                  <Text style={styles.onlineText}>{peerOnline ? 'Online' : 'Offline'}</Text>
                </View>
              )}
              {profile.isVerified && (
                <View style={styles.verifiedBadge}>
                  <ShieldCheck size={12} color="#fff" />
                  <Text style={styles.verifiedText}>Verified</Text>
                </View>
              )}
            </View>

            <Text style={styles.userId}>{profile.userId}</Text>

            <View style={styles.metaRow}>
              <View style={styles.metaPill}><Text style={styles.metaText}>{profile.age} yrs</Text></View>
              <View style={styles.metaPill}><Text style={styles.metaText}>{getGenderLetter(profile.gender)}</Text></View>
            </View>

            <Text style={styles.sectionLabel}>Interests</Text>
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
                    style={[styles.actionBtn, styles.blockBtn]}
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
        </View>
      </View>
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
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '85%',
    paddingTop: spacing.lg,
  },
  closeBtn: { position: 'absolute', top: spacing.md, right: spacing.lg, zIndex: 2 },
  content: { alignItems: 'center', padding: spacing.xl, paddingTop: spacing.md },
  avatar: { width: 96, height: 96, borderRadius: 48, marginBottom: spacing.md },
  avatarFallback: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: colors.rose100,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md,
  },
  avatarLetter: { fontSize: 36, fontWeight: '800', color: colors.primary },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  name: { fontSize: 22, fontWeight: '800', color: colors.textDark },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  onlineDot: { width: 8, height: 8, borderRadius: 4 },
  onlineOn: { backgroundColor: colors.emerald400 },
  onlineOff: { backgroundColor: '#9ca3af' },
  onlineText: { fontSize: 11, fontWeight: '600', color: colors.textGray },
  verifiedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.emerald400, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full,
  },
  verifiedText: { fontSize: 11, fontWeight: '700', color: '#fff' },
  userId: { fontSize: 13, color: colors.textGray, marginTop: 4, marginBottom: spacing.md },
  metaRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  metaPill: {
    backgroundColor: colors.rose50, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full,
  },
  metaText: { fontSize: 12, fontWeight: '600', color: colors.textGray },
  sectionLabel: {
    alignSelf: 'flex-start', fontSize: 12, fontWeight: '700', color: colors.textGray, marginBottom: spacing.sm,
  },
  interestBox: { alignSelf: 'stretch', marginBottom: spacing.sm },
  actions: { alignSelf: 'stretch', marginTop: spacing.lg },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  blockBtn: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
  unblockBtn: { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  actionText: { fontSize: 14, fontWeight: '700' },
  blockText: { color: colors.red400 },
  unblockText: { color: colors.emerald400 },
});
