import React, { useState } from 'react';
import {
  View,
  Modal,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ui/AppText';
import { strings, genderLabel } from '../i18n/strings';
import { X, ShieldCheck, Ban, UserCheck } from 'lucide-react-native';
import { PublicUserProfile } from '../types';
import { mediaUrl } from '../utils/mediaUrl';
import { themedStyles, type AppColorPalette, spacing, radius, fontSizes } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import { ChatTheme, DEFAULT_CHAT_THEME } from '../theme/chatThemes';
import InterestScrollBox from './ui/InterestScrollBox';
import { GradientAvatar } from './ui/GradientAvatar';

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
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const isDark = theme.mode === 'dark';

  React.useEffect(() => {
    if (visible) setAvatarFailed(false);
  }, [visible, profile?.avatarUri]);

  const insets = useSafeAreaInsets();
  if (!profile) return null;

  const showAvatar = !!profile.avatarUri && !avatarFailed;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[
            styles.card,
            {
              paddingBottom: insets.bottom,
              backgroundColor: theme.header,
              borderColor: isDark ? theme.border : 'transparent',
              borderTopWidth: isDark ? 1 : 0,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            hitSlop={11}
            accessibilityRole="button"
            accessibilityLabel={strings.a11y.closeProfile}
          >
            <X size={22} color={theme.mutedText} />
          </TouchableOpacity>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={styles.avatarWrap}>
              {showAvatar ? (
                <Image
                  source={{ uri: mediaUrl(profile.avatarUri) }}
                  style={styles.avatar}
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <GradientAvatar id={profile.id || profile.userId} name={profile.displayName} size={128} />
              )}
              {loading && (
                <View style={styles.avatarLoading}>
                  <ActivityIndicator size="small" color={colors.accent} />
                </View>
              )}
              {peerOnline === true && (
                <View style={[
                  styles.avatarOnlineBadge,
                  { borderColor: theme.header },
                ]} />
              )}
            </View>

            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: theme.titleText }]}>{profile.displayName}</Text>
              {peerOnline !== undefined && (
                <Text style={[styles.onlineText, peerOnline ? styles.onlineOnText : styles.onlineOffText]}>
                  {peerOnline ? strings.common.online : strings.common.offline}
                </Text>
              )}
              {profile.isVerified && (
                <View style={styles.verifiedBadge}>
                  <ShieldCheck size={12} color="#fff" />
                  <Text style={styles.verifiedText}>{strings.common.verified}</Text>
                </View>
              )}
            </View>

            <Text style={[styles.userId, { color: theme.mutedText }]}>@{profile.userId}</Text>

            <View style={styles.metaRow}>
              <View style={[styles.metaPill, isDark && { backgroundColor: theme.peerBubble }]}>
                <Text style={[styles.metaText, { color: theme.mutedText }]}>{strings.common.years(profile.age)}</Text>
              </View>
              <View style={[styles.metaPill, isDark && { backgroundColor: theme.peerBubble }]}>
                <Text style={[styles.metaText, { color: theme.mutedText }]}>
                  {genderLabel(profile.gender)}
                </Text>
              </View>
            </View>

            <Text style={[styles.sectionLabel, { color: theme.mutedText }]}>{strings.chat.interests}</Text>
            <InterestScrollBox interests={profile.interests} variant="bare" style={styles.interestBox} />

            {showBlockActions && (
              <View style={styles.actions}>
                {isBlockedByMe ? (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.unblockBtn]}
                    onPress={onUnblock}
                    activeOpacity={0.85}
                  >
                    <UserCheck size={16} color={colors.successText} />
                    <Text style={[styles.actionText, styles.unblockText]}>Unblock</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.blockBtn]}
                    onPress={onBlock}
                    activeOpacity={0.85}
                  >
                    <Ban size={16} color={colors.dangerText} />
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

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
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
    width: 128,
    height: 128,
    marginBottom: spacing.md,
  },
  avatar: { width: 128, height: 128, borderRadius: 64 },
  avatarLoading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 64,
  },
  avatarOnlineBadge: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.emerald400,
    borderWidth: 2.5,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  name: { fontSize: fontSizes.xl, fontWeight: '800' },
  onlineText: { fontSize: fontSizes.xs, fontWeight: '700' },
  onlineOnText: { color: colors.emerald600 },
  onlineOffText: { color: colors.textLight },
  verifiedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.emerald400, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full,
  },
  verifiedText: { fontSize: fontSizes.xs, fontWeight: '700', color: '#fff' },
  userId: { fontSize: fontSizes.sm, marginTop: 4, marginBottom: spacing.md },
  metaRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  metaPill: {
    backgroundColor: colors.rose50, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full,
  },
  metaText: { fontSize: fontSizes.xs, fontWeight: '600' },
  sectionLabel: {
    alignSelf: 'flex-start', fontSize: fontSizes.xs, fontWeight: '700', marginBottom: spacing.sm,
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
  blockBtn: { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
  unblockBtn: { backgroundColor: colors.successBg, borderColor: colors.successBorder },
  actionText: { fontSize: fontSizes.sm, fontWeight: '700' },
  blockText: { color: colors.dangerText },
  unblockText: { color: colors.successText },
}));
