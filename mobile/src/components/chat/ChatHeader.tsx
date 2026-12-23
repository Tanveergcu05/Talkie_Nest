import React, { useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '../ui/AppText';
import { strings } from '../../i18n/strings';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { GradientAvatar } from '../ui/GradientAvatar';
import Svg, { Circle } from 'react-native-svg';
import { ArrowLeft, BadgeCheck, MoreVertical } from 'lucide-react-native';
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

const TIMER_SIZE = 44;
const TIMER_RADIUS = (TIMER_SIZE - 5) / 2;
const TIMER_LENGTH = 2 * Math.PI * TIMER_RADIUS;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface Props {
  friendName: string;
  /** Stable peer id — picks the avatar gradient. */
  peerId?: string;
  /** Talkie ID shown under the display name */
  talkieId?: string;
  avatarUri?: string;
  secondsLeft: number;
  /** Full length of the current window (90s, or the +5 min extension). Drives the ring. */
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

  // ── Ring around the seconds (UI thread): empties over the window ──
  const ratio = totalSeconds > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSeconds)) : 0;
  const progress = useSharedValue(ratio);
  const lastSecondsRef = useRef(secondsLeft);
  useEffect(() => {
    const prev = lastSecondsRef.current;
    lastSecondsRef.current = secondsLeft;
    // A normal 1s tick glides linearly so the ring never looks steppy;
    // jumps (extension, resync) animate quickly instead.
    const isTick = prev - secondsLeft === 1;
    progress.value = withTiming(ratio, {
      duration: isTick && !reduceMotion ? 1000 : 250,
      easing: isTick ? Easing.linear : Easing.out(Easing.quad),
    });
  }, [ratio, secondsLeft, progress, reduceMotion]);
  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: TIMER_LENGTH * (1 - progress.value),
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
        <ArrowLeft size={22} color={theme.titleText} />
        {otherUnreadCount > 0 && (
          <View style={[styles.unreadBadge, { borderColor: theme.header }]}>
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
          {peerOnline === true && <View style={[styles.onlineBadge, { borderColor: theme.header }]} />}
        </View>

        <View style={styles.nameCol}>
          <View style={styles.nameRow}>
            <Text style={[styles.friendName, { color: theme.titleText }]} numberOfLines={1}>{friendName}</Text>
            {isAi && (
              <View style={styles.aiBadge} accessibilityLabel="AI chat partner">
                <Text style={styles.aiBadgeText}>AI</Text>
              </View>
            )}
            {isVerified && !isAi && (
              <View accessible accessibilityLabel={strings.common.verified}>
                <BadgeCheck size={16} color={colors.emerald600} />
              </View>
            )}
          </View>
          <Text style={[styles.statusText, { color: theme.mutedText }]} numberOfLines={1}>
            {isAi ? 'AI chat partner · not a real person' : (
              <>
                {peerOnline !== undefined && (
                  <Text style={peerOnline ? styles.onlineText : undefined}>
                    {peerOnline ? strings.common.online : strings.common.offline}
                  </Text>
                )}
                {peerOnline !== undefined && showTalkieId ? ' · ' : ''}
                {showTalkieId ? `@${talkieId}` : ''}
              </>
            )}
          </Text>
        </View>
      </TouchableOpacity>

      {!isSafeZone && (
        <Animated.View
          style={[styles.timer, pulseStyle]}
          accessible
          accessibilityRole="timer"
          accessibilityLabel={`${secondsLeft} seconds left`}
        >
          <Svg width={TIMER_SIZE} height={TIMER_SIZE} style={styles.timerRing}>
            <Circle
              cx={TIMER_SIZE / 2} cy={TIMER_SIZE / 2} r={TIMER_RADIUS}
              stroke={theme.border} strokeWidth={3} fill="none"
            />
            <AnimatedCircle
              cx={TIMER_SIZE / 2} cy={TIMER_SIZE / 2} r={TIMER_RADIUS}
              stroke={urgent ? colors.red500 : colors.primary} strokeWidth={3} strokeLinecap="round" fill="none"
              strokeDasharray={TIMER_LENGTH}
              animatedProps={ringProps}
            />
          </Svg>
          <Text
            style={[styles.timerText, secondsLeft > 99 && styles.timerTextLong, { color: urgent ? colors.dangerText : theme.titleText }]}
            maxFontSizeMultiplier={1}
          >
            {secondsLeft > 99 ? formatTimer(secondsLeft).replace(/^0/, '') : secondsLeft}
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
        <MoreVertical size={22} color={theme.titleText} />
      </TouchableOpacity>
    </View>
    </View>
  );
}

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
  container: {
    borderBottomWidth: 1,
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
  },
  unreadBadgeText: {
    color: colors.onPrimary,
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
  },
  nameCol: { flex: 1, minWidth: 0, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  friendName: {
    fontSize: fontSizes.md,
    fontWeight: '700',
    flexShrink: 1,
  },
  aiBadgeText: { color: colors.white, fontSize: fontSizes.xs, fontWeight: '800' },
  aiBadge: {
    backgroundColor: colors.violet600,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    flexShrink: 0,
  },
  statusText: { fontSize: fontSizes.xs, marginTop: 1 },
  onlineText: { color: colors.emerald600, fontWeight: '600' },
  timer: { width: TIMER_SIZE, height: TIMER_SIZE, alignItems: 'center', justifyContent: 'center' },
  timerRing: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  timerText: { fontSize: fontSizes.sm, fontWeight: '800', fontVariant: ['tabular-nums'] },
  /** m:ss after more time was added: has to fit inside the ring. */
  timerTextLong: { fontSize: fontSizes.xs, letterSpacing: -0.2 },
}));
