import React, { useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui/AppText';
import { strings } from '../../i18n/strings';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { GradientAvatar } from '../ui/GradientAvatar';
import { ArrowLeft, MoreVertical, ShieldCheck } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { themedStyles, type AppColorPalette, fontSizes, MAX_FONT_SCALE_TIGHT } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { ChatTheme } from '../../theme/chatThemes';
import { formatTimer } from '../../utils/matchUtils';
import { hapticLight, hapticWarning } from '../../utils/haptics';

/** Seconds at which the timer turns red, pulses and starts haptic ticks. */
const URGENT_SECONDS = 15;
/** Haptic ticks inside the urgent window (first one is a warning pattern). */
const HAPTIC_TICKS = new Set([15, 10, 5, 4, 3, 2, 1]);

interface Props {
  friendName: string;
  /** Stable peer id — picks the avatar gradient. */
  peerId?: string;
  /** Talkie ID shown under the display name */
  talkieId?: string;
  avatarUri?: string;
  secondsLeft: number;
  /** Full length of the current window (90s, or the +5 min extension). Drives the progress bar. */
  totalSeconds: number;
  isSafeZone: boolean;
  showMenu: boolean;
  theme: ChatTheme;
  isVerified?: boolean;
  peerOnline?: boolean;
  /** Chat partner is the AI fallback, not a real person. Always disclosed. */
  isAi?: boolean;
  /** Unread messages from other chats (WhatsApp / Telegram style). */
  otherUnreadCount?: number;
  onExit: () => void;
  onToggleMenu: () => void;
  onPressName?: () => void;
  onPressUnread?: () => void;
}

export default function ChatHeader({
  friendName,
  peerId,
  talkieId,
  avatarUri,
  secondsLeft,
  totalSeconds,
  isSafeZone,
  showMenu,
  theme,
  isVerified,
  peerOnline,
  isAi = false,
  otherUnreadCount = 0,
  onExit,
  onToggleMenu,
  onPressName,
  onPressUnread,
}: Props) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const urgent = !isSafeZone && secondsLeft <= URGENT_SECONDS;
  const reduceMotion = useReducedMotion();

  // ── Progress bar (UI thread): scaleX from 1 → 0 over the window ──
  const ratio = totalSeconds > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSeconds)) : 0;
  const progress = useSharedValue(ratio);
  const lastSecondsRef = useRef(secondsLeft);
  useEffect(() => {
    const prev = lastSecondsRef.current;
    lastSecondsRef.current = secondsLeft;
    // A normal 1s tick glides linearly so the bar never looks steppy;
    // jumps (extension, resync) animate quickly instead.
    const isTick = prev - secondsLeft === 1;
    progress.value = withTiming(ratio, {
      duration: isTick && !reduceMotion ? 1000 : 250,
      easing: isTick ? Easing.linear : Easing.out(Easing.quad),
    });
  }, [ratio, secondsLeft, progress, reduceMotion]);
  const progressStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.value }],
  }));

  // ── Pulse in the last 15 seconds (UI thread) ──
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (urgent && !reduceMotion) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.1, { duration: 280, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 420, easing: Easing.in(Easing.quad) }),
        ),
        -1,
        false,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(1, { duration: 150 });
    }
    return () => cancelAnimation(pulse);
  }, [urgent, reduceMotion, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  // ── Light haptic ticks in the last 15 seconds (once per second value) ──
  const lastHapticRef = useRef<number | null>(null);
  useEffect(() => {
    if (isSafeZone || !HAPTIC_TICKS.has(secondsLeft)) return;
    if (lastHapticRef.current === secondsLeft) return;
    lastHapticRef.current = secondsLeft;
    if (secondsLeft === URGENT_SECONDS) hapticWarning();
    else hapticLight();
  }, [secondsLeft, isSafeZone]);
  const unreadLabel = otherUnreadCount > 99 ? '99+' : String(otherUnreadCount);
  const showTalkieId = !!talkieId && talkieId !== friendName;

  return (
    <View style={[
      styles.container,
      { backgroundColor: theme.header, borderBottomColor: theme.border, paddingTop: insets.top },
    ]}>
    <View style={styles.header}>
      <TouchableOpacity
        onPress={otherUnreadCount > 0 && onPressUnread ? onPressUnread : onExit}
        style={styles.backWrap}
        hitSlop={5}
        accessibilityRole="button"
        accessibilityLabel={otherUnreadCount > 0 ? strings.a11y.backWithUnread(otherUnreadCount) : strings.common.back}
      >
        <ArrowLeft size={22} color={colors.textGray} />
        {otherUnreadCount > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText} maxFontSizeMultiplier={MAX_FONT_SCALE_TIGHT}>{unreadLabel}</Text>
          </View>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.profileTap}
        onPress={onPressName}
        disabled={!onPressName}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={strings.a11y.openProfile(friendName)}
      >
        <View style={styles.avatarWrap}>
          <GradientAvatar id={peerId} name={friendName} uri={avatarUri} size={40} />
          {peerOnline === true && <View style={styles.onlineBadge} />}
        </View>

        <View style={styles.nameCol}>
          <View style={styles.nameRow}>
            <Text style={[styles.friendName, { color: theme.titleText }]} numberOfLines={1}>{friendName}</Text>
            {isAi && (
              <View style={styles.aiBadge} accessibilityLabel="AI chat partner">
                <Text style={styles.verifiedBadgeText}>AI</Text>
              </View>
            )}
            {isVerified && !isAi && (
              <View style={styles.verifiedBadge}>
                <ShieldCheck size={12} color={colors.white} />
                <Text style={styles.verifiedBadgeText}>Verified</Text>
              </View>
            )}
          </View>
          {showTalkieId ? (
            <Text style={styles.talkieId} numberOfLines={1}>@{talkieId}</Text>
          ) : null}
          {isAi ? (
            <Text style={[styles.statusText, styles.onlineText]}>AI chat partner · not a real person</Text>
          ) : peerOnline !== undefined && (
            <Text style={[styles.statusText, peerOnline ? styles.onlineText : styles.offlineText]}>
              {peerOnline ? 'Online' : 'Offline'}
            </Text>
          )}
        </View>
      </TouchableOpacity>

      {!isSafeZone && (
        <Animated.View
          style={[styles.timerBadge, urgent && styles.timerUrgent, pulseStyle]}
          accessible
          accessibilityRole="timer"
          accessibilityLabel={`${secondsLeft} seconds left`}
        >
          <View style={[styles.timerDot, urgent && styles.timerDotUrgent]} />
          <Text style={[styles.timerText, urgent && styles.timerTextUrgent]}>
            {formatTimer(secondsLeft)}
          </Text>
        </Animated.View>
      )}

      <TouchableOpacity
        onPress={onToggleMenu}
        style={styles.iconBtn}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={strings.a11y.chatOptions}
        accessibilityState={{ expanded: showMenu }}
      >
        <MoreVertical size={22} color={colors.textGray} />
      </TouchableOpacity>
    </View>
    {!isSafeZone && (
      <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
        <Animated.View
          style={[
            styles.progressFill,
            { backgroundColor: urgent ? colors.red500 : colors.primary },
            progressStyle,
          ]}
        />
      </View>
    )}
    </View>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  container: {
    borderBottomWidth: 1,
  },
  progressTrack: {
    height: 3,
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: 3,
    width: '100%',
    transformOrigin: 'left',
  },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
    gap: 4,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backWrap: {
    padding: 6,
    position: 'relative',
    marginRight: 2,
  },
  unreadBadge: {
    position: 'absolute',
    top: 0,
    right: -2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 4,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.chatHeader,
  },
  unreadBadgeText: {
    color: colors.white,
    fontSize: fontSizes.xs,
    fontWeight: '800',
    lineHeight: 14,
  },
  profileTap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  avatarWrap: {
    position: 'relative',
    width: 40,
    height: 40,
  },
  onlineBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.emerald400,
    borderWidth: 2,
    borderColor: colors.chatHeader,
  },
  nameCol: { flex: 1, minWidth: 0, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  friendName: {
    fontSize: fontSizes.md,
    fontWeight: '700',
    flexShrink: 1,
  },
  talkieId: {
    fontSize: fontSizes.xs,
    fontWeight: '600',
    color: colors.textLight,
    marginTop: 1,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.emerald400,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    flexShrink: 0,
  },
  verifiedBadgeText: {
    color: colors.white,
    fontSize: fontSizes.xs,
    fontWeight: '800',
  },
  aiBadge: {
    backgroundColor: colors.violet600,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    flexShrink: 0,
  },
  statusText: { fontSize: fontSizes.xs, fontWeight: '600', marginTop: 1 },
  onlineText: { color: colors.emerald400 },
  offlineText: { color: colors.textLight },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: colors.rose50,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.rose200,
  },
  timerDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.primary },
  timerUrgent: { borderColor: colors.red500 },
  timerDotUrgent: { backgroundColor: colors.red500 },
  timerText: { fontSize: fontSizes.sm, fontWeight: '800', color: colors.primary, fontVariant: ['tabular-nums'] },
  timerTextUrgent: { color: colors.red500 },
}));
