import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Easing,
  ScrollView,
} from 'react-native';
import { Text } from './ui/AppText';
import { strings } from '../i18n/strings';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Compass, Radio, Users, Zap } from 'lucide-react-native';
import { spacing, typography, type AppColorPalette, fontSizes } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import GradientButton from './ui/GradientButton';
import AppBrandLogo from './ui/AppBrandLogo';
import {
  connectSocket, joinQueue, leaveQueue, onSocket, offSocket, getSocket,
} from '../services/socketService';
import {
  MatchResult, joinMatchQueue, cancelMatchQueue, isMatchResult,
  requestAiFallback,
} from '../services/matchApi';
import { hapticSuccess } from '../utils/haptics';
import { toUserMessage, USER_ERROR } from '../utils/userFacingError';

interface Props {
  onCancel: () => void;
  onMatched: (result: MatchResult) => void;
  interests?: string[];
  onlineCount?: number;
}

function isValidMatch(result: MatchResult): boolean {
  if (result.mode === 'ai_test' && result.peer?.id) return true;
  return result.mode === 'p2p' && !!result.peer?.id;
}

const AI_FALLBACK_MS = 7_000;

export default function SearchingScreen({ onCancel, onMatched, onlineCount = 0 }: Props) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const pulse1 = useRef(new Animated.Value(0)).current;
  const pulse2 = useRef(new Animated.Value(0)).current;
  const pulse3 = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const fadeIn = useRef(new Animated.Value(0)).current;
  const animLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const matchedRef = useRef(false);
  const cancelledRef = useRef(false);
  const aiTriedRef = useRef(false);
  const pollFailsRef = useRef(0);
  const [statusText, setStatusText] = useState(strings.searching.lookingOnline);
  const [liveCount, setLiveCount] = useState(onlineCount);
  const [restrictedMessage, setRestrictedMessage] = useState<string | null>(null);
  const [showAiFallback, setShowAiFallback] = useState(false);
  const [connectingAi, setConnectingAi] = useState(false);

  useEffect(() => {
    if (typeof onlineCount === 'number') setLiveCount(onlineCount);
  }, [onlineCount]);

  useEffect(() => {
    const makePulse = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 2000, easing: Easing.out(Easing.ease), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      );

    animLoopRef.current = Animated.parallel([
      makePulse(pulse1, 0),
      makePulse(pulse2, 600),
      makePulse(pulse3, 1200),
      Animated.loop(
        Animated.timing(spin, { toValue: 1, duration: 8000, easing: Easing.linear, useNativeDriver: true }),
      ),
      Animated.timing(fadeIn, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]);
    animLoopRef.current.start();

    const finish = (result: MatchResult) => {
      if (matchedRef.current || cancelledRef.current) return;
      if (!isValidMatch(result)) return;
      matchedRef.current = true;
      hapticSuccess();
      setStatusText(strings.searching.matchFound);
      onMatched(result);
    };

    const onMatch = (result: MatchResult) => finish(result);

    const onPresence = (data: { onlineCount?: number; freeCount?: number }) => {
      if (typeof data.onlineCount === 'number') setLiveCount(data.onlineCount);
      else if (typeof data.freeCount === 'number') setLiveCount(data.freeCount);
    };

    const onRestricted = (data: { message?: string }) => {
      setRestrictedMessage(data.message || strings.searching.restrictedBody);
    };

    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let aiTimer: ReturnType<typeof setTimeout> | null = null;

    const run = async () => {
      try {
        setStatusText(strings.common.connecting);
        await connectSocket();
        if (cancelledRef.current) return;
        onSocket('match_found', onMatch as (...args: unknown[]) => void);
        onSocket('presence_update', onPresence as (...args: unknown[]) => void);
        onSocket('account_restricted', onRestricted as (...args: unknown[]) => void);
        setStatusText(strings.searching.lookingShort);
        joinQueue();
        // After 7s offer AI opt-in — do not auto-match
        aiTimer = setTimeout(() => {
          if (matchedRef.current || cancelledRef.current) return;
          setShowAiFallback(true);
          setStatusText(strings.searching.stillSearchingAi);
        }, AI_FALLBACK_MS);
      } catch {
        setStatusText(strings.common.connecting);
      }

      pollTimer = setInterval(async () => {
        if (matchedRef.current || cancelledRef.current) return;
        try {
          if (!getSocket()?.connected) {
            await connectSocket();
            onSocket('match_found', onMatch as (...args: unknown[]) => void);
            onSocket('presence_update', onPresence as (...args: unknown[]) => void);
            joinQueue();
          }
          const res = await joinMatchQueue(getSocket()?.id);
          pollFailsRef.current = 0;
          if (isMatchResult(res) && isValidMatch(res)) finish(res);
          else {
            setStatusText((prev) => (
              prev === strings.searching.stillSearchingAi
              || prev === strings.searching.stillSearching
              || prev === strings.common.connecting
                ? prev
                : strings.searching.lookingShort
            ));
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.toLowerCase().includes('restricted')) {
            setRestrictedMessage(
              toUserMessage(msg, strings.searching.restrictedBody),
            );
            return;
          }
          pollFailsRef.current += 1;
          setStatusText(pollFailsRef.current >= 5
            ? USER_ERROR.connection
            : strings.searching.reconnecting);
        }
      }, 2000);
    };

    run();

    return () => {
      cancelledRef.current = true;
      animLoopRef.current?.stop();
      pulse1.stopAnimation();
      pulse2.stopAnimation();
      pulse3.stopAnimation();
      spin.stopAnimation();
      fadeIn.stopAnimation();
      if (pollTimer) clearInterval(pollTimer);
      if (aiTimer) clearTimeout(aiTimer);
      offSocket('match_found', onMatch as (...args: unknown[]) => void);
      offSocket('presence_update', onPresence as (...args: unknown[]) => void);
      offSocket('account_restricted', onRestricted as (...args: unknown[]) => void);
      leaveQueue();
      cancelMatchQueue().catch(() => {});
    };
  }, [onMatched, pulse1, pulse2, pulse3, spin, fadeIn]);

  const spinInterpolate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const renderRing = (anim: Animated.Value, size: number) => {
    const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.4] });
    const opacity = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 0.3, 0] });
    return (
      <Animated.View
        style={[
          styles.ring,
          { width: size, height: size, borderRadius: size / 2, transform: [{ scale }], opacity },
        ]}
      />
    );
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    leaveQueue();
    cancelMatchQueue().catch(() => {});
    onCancel();
  };

  const handleChatWithAi = async () => {
    if (matchedRef.current || cancelledRef.current || aiTriedRef.current) return;
    aiTriedRef.current = true;
    setConnectingAi(true);
    setStatusText(strings.common.connecting);
    try {
      if (!getSocket()?.connected) await connectSocket();
      if (cancelledRef.current) return;
      const queued = await joinMatchQueue(getSocket()?.id);
      if (cancelledRef.current) return;
      if (isMatchResult(queued) && isValidMatch(queued)) {
        matchedRef.current = true;
        setStatusText(strings.searching.matchFound);
        onMatched(queued);
        return;
      }
      const result = await requestAiFallback();
      if (cancelledRef.current) return;
      if (isValidMatch(result)) {
        matchedRef.current = true;
        setStatusText(strings.searching.matchFound);
        onMatched(result);
      } else {
        setStatusText(strings.searching.stillSearching);
        aiTriedRef.current = false;
      }
    } catch {
      if (!cancelledRef.current) {
        setStatusText(strings.searching.stillSearching);
        aiTriedRef.current = false;
      }
    } finally {
      setConnectingAi(false);
    }
  };

  if (restrictedMessage) {
    return (
      <LinearGradient colors={[colors.welcomeBgTop, colors.welcomeBgBottom]} style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <AppBrandLogo variant="header" />
        </View>
        <View style={styles.content}>
          <Text style={styles.title}>{strings.searching.restrictedTitle}</Text>
          <Text style={styles.subtitle}>{restrictedMessage}</Text>
          <GradientButton label={strings.common.goBack} variant="outline" onPress={handleCancel} style={styles.cancelBtn} />
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={[colors.welcomeBgTop, colors.welcomeBgBottom]} style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <AppBrandLogo variant="header" />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Animated.View style={[styles.content, { opacity: fadeIn }]}>
          <View style={styles.onlineBanner}>
            <Users size={16} color={colors.primary} />
            <Text style={styles.onlineText}>
              <Text style={styles.onlineNum}>{Math.max(liveCount, 0).toLocaleString()}</Text> {strings.searching.usersOnline}
            </Text>
            <View style={styles.livePill}>
              <Zap size={10} color={colors.emerald400} />
              <Text style={styles.liveText}>{strings.searching.live}</Text>
            </View>
          </View>

          <View style={styles.radarWrap}>
            {renderRing(pulse1, 180)}
            {renderRing(pulse2, 230)}
            {renderRing(pulse3, 280)}
            <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.compassCircle}>
              <Animated.View style={{ transform: [{ rotate: spinInterpolate }] }}>
                <Compass size={40} color="#fff" />
              </Animated.View>
              <View style={styles.liveBadge}>
                <Radio size={10} color={colors.emerald400} />
              </View>
            </LinearGradient>
          </View>

          <Text style={styles.title}>{strings.searching.title}</Text>
          <Text style={styles.subtitle}>{strings.searching.subtitle}</Text>

          <View style={styles.statusRow}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>{statusText}</Text>
          </View>

        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        {showAiFallback ? (
          <GradientButton
            label={connectingAi ? strings.common.connecting : strings.searching.chatWithAi}
            onPress={() => { void handleChatWithAi(); }}
            disabled={connectingAi}
            style={styles.footerBtn}
          />
        ) : null}
        <GradientButton
          label={strings.searching.cancelSearch}
          variant="outline"
          onPress={handleCancel}
          style={styles.footerBtn}
        />
      </View>
    </LinearGradient>
  );
}

function createStyles(colors: AppColorPalette) {
  return StyleSheet.create({
    root: { flex: 1 },
    header: {
      minHeight: 56,
      paddingVertical: 10,
      paddingHorizontal: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.card,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    scrollContent: { flexGrow: 1, paddingBottom: spacing.md },
    content: {
      flexGrow: 1,
      alignItems: 'center',
      width: '100%',
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.md,
      paddingBottom: spacing.md,
    },
    onlineBanner: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: colors.card, paddingHorizontal: 16, paddingVertical: 10,
      borderRadius: 999, marginBottom: spacing.md,
      borderWidth: 1, borderColor: colors.rose200,
    },
    onlineText: { fontSize: fontSizes.sm, color: colors.textGray, fontWeight: '600' },
    onlineNum: { fontWeight: '800', color: colors.primary },
    livePill: {
      flexDirection: 'row', alignItems: 'center', gap: 3,
      backgroundColor: colors.mutedBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
    },
    liveText: { fontSize: fontSizes.xs, fontWeight: '800', color: colors.emerald600 },
    radarWrap: { width: 280, height: 280, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
    ring: {
      position: 'absolute',
      borderWidth: 2,
      borderColor: colors.rose200,
    },
    compassCircle: {
      width: 88, height: 88, borderRadius: 44,
      alignItems: 'center', justifyContent: 'center',
    },
    liveBadge: {
      position: 'absolute', bottom: 4, right: 4,
      width: 22, height: 22, borderRadius: 11,
      backgroundColor: colors.card,
      alignItems: 'center', justifyContent: 'center',
    },
    title: { ...typography.title, color: colors.textDark, textAlign: 'center' },
    subtitle: { fontSize: fontSizes.sm, color: colors.textGray, textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 16 },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.lg },
    statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
    statusText: { fontSize: fontSizes.xs, color: colors.textGray, fontWeight: '600', flexShrink: 1 },
    cancelBtn: { marginTop: spacing.xl, width: '100%' },
    footer: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.sm,
      gap: spacing.sm,
      backgroundColor: colors.card,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    footerBtn: { width: '100%' },
  });
}
