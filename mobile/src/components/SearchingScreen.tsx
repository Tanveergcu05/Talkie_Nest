import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, Animated, Easing, ScrollView, TouchableOpacity, AppState,
  type AppStateStatus,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Compass, Radio, Users, Zap } from 'lucide-react-native';
import { spacing, typography, radius, type AppColorPalette } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import GradientButton from './ui/GradientButton';
import AppBrandLogo from './ui/AppBrandLogo';
import {
  connectSocket, joinQueue, leaveQueue, onSocket, offSocket, getSocket,
} from '../services/socketService';
import {
  MatchResult, joinMatchQueue, cancelMatchQueue, isMatchResult,
  requestAiFallback, getOnlinePreview, OnlinePreviewUser, reconnectToPeerDetailed,
} from '../services/matchApi';
import { toUserMessage, USER_ERROR } from '../utils/userFacingError';
import { shouldRunSearchPoll } from '../utils/lifecyclePolicy';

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
const PREVIEW_POLL_MS = 4_000;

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
  const [statusText, setStatusText] = useState('Looking for someone online...');
  const [liveCount, setLiveCount] = useState(onlineCount);
  const [restrictedMessage, setRestrictedMessage] = useState<string | null>(null);
  const [previewUsers, setPreviewUsers] = useState<OnlinePreviewUser[]>([]);
  const [openingPeerId, setOpeningPeerId] = useState<string | null>(null);
  const [showAiFallback, setShowAiFallback] = useState(false);
  const [connectingAi, setConnectingAi] = useState(false);

  useEffect(() => {
    if (typeof onlineCount === 'number') setLiveCount(onlineCount);
  }, [onlineCount]);

  const refreshPreview = useCallback(async () => {
    if (matchedRef.current || cancelledRef.current) return;
    try {
      const users = await getOnlinePreview(20);
      if (!cancelledRef.current) setPreviewUsers(users);
    } catch {
      /* keep previous list */
    }
  }, []);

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
      setStatusText('Match found!');
      onMatched(result);
    };

    const onMatch = (result: MatchResult) => finish(result);

    const onPresence = (data: { onlineCount?: number; freeCount?: number }) => {
      if (typeof data.onlineCount === 'number') setLiveCount(data.onlineCount);
      else if (typeof data.freeCount === 'number') setLiveCount(data.freeCount);
    };

    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let previewTimer: ReturnType<typeof setInterval> | null = null;
    let aiTimer: ReturnType<typeof setTimeout> | null = null;
    const pollInFlightRef = { current: false };
    const restrictedRef = { current: false };
    const appStateRef = { current: AppState.currentState as AppStateStatus };

    const stopTimers = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (previewTimer) {
        clearInterval(previewTimer);
        previewTimer = null;
      }
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
    };

    const onRestricted = (data: { message?: string }) => {
      restrictedRef.current = true;
      setRestrictedMessage(data.message || 'Your account is restricted due to reports from other users.');
      stopTimers();
      leaveQueue();
      cancelMatchQueue().catch(() => {});
    };

    const tickPoll = async () => {
      if (!shouldRunSearchPoll({
        inFlight: pollInFlightRef.current,
        cancelled: cancelledRef.current,
        matched: matchedRef.current,
        restricted: restrictedRef.current,
        appState: appStateRef.current,
      })) return;

      pollInFlightRef.current = true;
      try {
        if (!getSocket()?.connected) {
          await connectSocket();
          if (cancelledRef.current || restrictedRef.current) return;
          joinQueue();
        }
        const res = await joinMatchQueue(getSocket()?.id);
        pollFailsRef.current = 0;
        if (isMatchResult(res) && isValidMatch(res)) finish(res);
        else {
          setStatusText((prev) => (
            prev.startsWith('Still waiting') || prev.startsWith('Connecting')
              ? prev
              : 'Looking for someone...'
          ));
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('restricted')) {
          restrictedRef.current = true;
          setRestrictedMessage(
            toUserMessage(msg, 'Your account is restricted due to reports from other users.'),
          );
          stopTimers();
          leaveQueue();
          return;
        }
        pollFailsRef.current += 1;
        setStatusText(pollFailsRef.current >= 5
          ? USER_ERROR.connection
          : 'Reconnecting...');
      } finally {
        pollInFlightRef.current = false;
      }
    };

    const run = async () => {
      try {
        setStatusText('Connecting...');
        // Register once — socket registry rebinds across reconnect/recreate
        onSocket('match_found', onMatch as (...args: unknown[]) => void);
        onSocket('presence_update', onPresence as (...args: unknown[]) => void);
        onSocket('account_restricted', onRestricted as (...args: unknown[]) => void);
        await connectSocket();
        if (cancelledRef.current) return;
        setStatusText('Looking for someone...');
        joinQueue();
        void refreshPreview();
        aiTimer = setTimeout(() => {
          if (matchedRef.current || cancelledRef.current || restrictedRef.current) return;
          setShowAiFallback(true);
          setStatusText('Still waiting — try connecting now');
        }, AI_FALLBACK_MS);
      } catch {
        setStatusText('Connecting...');
      }

      pollTimer = setInterval(() => { void tickPoll(); }, 2000);
      previewTimer = setInterval(() => {
        if (restrictedRef.current || cancelledRef.current || matchedRef.current) return;
        if (appStateRef.current !== 'active') return;
        void refreshPreview();
      }, PREVIEW_POLL_MS);
    };

    run();

    const appSub = AppState.addEventListener('change', (state) => {
      appStateRef.current = state;
      if (state !== 'active') return;
      if (matchedRef.current || cancelledRef.current || restrictedRef.current) return;
      void connectSocket().then(() => {
        if (!cancelledRef.current && !restrictedRef.current) joinQueue();
      }).catch(() => {});
    });

    return () => {
      cancelledRef.current = true;
      appSub.remove();
      animLoopRef.current?.stop();
      pulse1.stopAnimation();
      pulse2.stopAnimation();
      pulse3.stopAnimation();
      spin.stopAnimation();
      fadeIn.stopAnimation();
      stopTimers();
      offSocket('match_found', onMatch as (...args: unknown[]) => void);
      offSocket('presence_update', onPresence as (...args: unknown[]) => void);
      offSocket('account_restricted', onRestricted as (...args: unknown[]) => void);
      leaveQueue();
      cancelMatchQueue().catch(() => {});
    };
  }, [onMatched, pulse1, pulse2, pulse3, spin, fadeIn, refreshPreview]);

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
    setStatusText('Connecting…');
    try {
      if (!getSocket()?.connected) await connectSocket();
      if (cancelledRef.current) return;
      const queued = await joinMatchQueue(getSocket()?.id);
      if (cancelledRef.current) return;
      if (isMatchResult(queued) && isValidMatch(queued)) {
        matchedRef.current = true;
        setStatusText('Match found!');
        onMatched(queued);
        return;
      }
      const result = await requestAiFallback();
      if (cancelledRef.current) return;
      if (isValidMatch(result)) {
        matchedRef.current = true;
        setStatusText('Match found!');
        onMatched(result);
      } else {
        setStatusText('Still searching…');
        aiTriedRef.current = false;
      }
    } catch {
      if (!cancelledRef.current) {
        setStatusText('Still searching…');
        aiTriedRef.current = false;
      }
    } finally {
      setConnectingAi(false);
    }
  };

  const handleOpenPreviewUser = async (user: OnlinePreviewUser) => {
    if (matchedRef.current || cancelledRef.current || openingPeerId) return;
    setOpeningPeerId(user.id);
    setStatusText(`Opening chat with ${user.displayName}...`);
    try {
      leaveQueue();
      await cancelMatchQueue().catch(() => {});
      if (cancelledRef.current) return;
      const outcome = await reconnectToPeerDetailed(user.id);
      if (cancelledRef.current) return;
      if (!outcome.ok) {
        setStatusText(outcome.blocked ? 'Messaging is blocked with this user' : 'Could not open chat — still searching');
        joinQueue();
        return;
      }
      if (cancelledRef.current) return;
      matchedRef.current = true;
      const r = outcome.result;
      onMatched({
        roomId: r.roomId,
        chatId: r.chatId,
        mode: 'p2p',
        peer: r.peer,
        expiresAt: new Date(Date.now() + 90_000).toISOString(),
      });
    } catch {
      if (!cancelledRef.current) {
        setStatusText('Could not open chat — still searching');
        joinQueue();
      }
    } finally {
      setOpeningPeerId(null);
    }
  };

  const girls = previewUsers.filter((u) => u.label === 'girl');
  const boys = previewUsers.filter((u) => u.label === 'boy');
  const others = previewUsers.filter((u) => u.label === 'other');

  if (restrictedMessage) {
    return (
      <LinearGradient colors={[colors.welcomeBgTop, colors.welcomeBgBottom]} style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <AppBrandLogo variant="header" />
        </View>
        <View style={styles.content}>
          <Text style={styles.title}>Account restricted</Text>
          <Text style={styles.subtitle}>{restrictedMessage}</Text>
          <GradientButton label="Go back" variant="outline" onPress={handleCancel} style={styles.cancelBtn} />
        </View>
      </LinearGradient>
    );
  }

  const renderPreviewChip = (user: OnlinePreviewUser) => {
    const labelColor =
      user.label === 'girl' ? '#db2777' : user.label === 'boy' ? '#2563eb' : colors.textGray;
    const labelBg =
      user.label === 'girl' ? '#fce7f3' : user.label === 'boy' ? '#dbeafe' : colors.rose50;
    const labelText = user.label === 'girl' ? 'Girl' : user.label === 'boy' ? 'Boy' : 'Other';
    return (
      <TouchableOpacity
        key={user.id}
        style={styles.previewChip}
        onPress={() => { void handleOpenPreviewUser(user); }}
        disabled={!!openingPeerId}
        activeOpacity={0.85}
      >
        <View style={styles.previewAvatar}>
          <Text style={styles.previewAvatarText}>{(user.displayName.trim().charAt(0) || '?').toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.previewName} numberOfLines={1}>{user.displayName}</Text>
          <Text style={styles.previewId} numberOfLines={1}>{user.userId}</Text>
        </View>
        <View style={[styles.genderPill, { backgroundColor: labelBg }]}>
          <Text style={[styles.genderPillText, { color: labelColor }]}>{labelText}</Text>
        </View>
      </TouchableOpacity>
    );
  };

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
              <Text style={styles.onlineNum}>{Math.max(liveCount, 0).toLocaleString()}</Text> users online now
            </Text>
            <View style={styles.livePill}>
              <Zap size={10} color={colors.emerald400} />
              <Text style={styles.liveText}>LIVE</Text>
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

          <Text style={styles.title}>Scanning the Nest...</Text>
          <Text style={styles.subtitle}>Looking for someone to chat with...</Text>

          <View style={styles.statusRow}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>{statusText}</Text>
          </View>

          {previewUsers.length > 0 && (
            <View style={styles.previewSection}>
              <Text style={styles.previewTitle}>Online now (tap to chat)</Text>
              {girls.length > 0 && (
                <>
                  <Text style={styles.previewGroup}>Girls · {girls.length}</Text>
                  {girls.map(renderPreviewChip)}
                </>
              )}
              {boys.length > 0 && (
                <>
                  <Text style={styles.previewGroup}>Boys · {boys.length}</Text>
                  {boys.map(renderPreviewChip)}
                </>
              )}
              {others.length > 0 && (
                <>
                  <Text style={styles.previewGroup}>Others · {others.length}</Text>
                  {others.map(renderPreviewChip)}
                </>
              )}
            </View>
          )}
        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        {showAiFallback ? (
          <GradientButton
            label={connectingAi ? 'Connecting…' : 'Still waiting — connect now'}
            onPress={() => { void handleChatWithAi(); }}
            disabled={connectingAi || !!openingPeerId}
            style={styles.footerBtn}
          />
        ) : null}
        <GradientButton
          label="Cancel Search"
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
    onlineText: { fontSize: 13, color: colors.textGray, fontWeight: '600' },
    onlineNum: { fontWeight: '800', color: colors.primary },
    livePill: {
      flexDirection: 'row', alignItems: 'center', gap: 3,
      backgroundColor: colors.mutedBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
    },
    liveText: { fontSize: 9, fontWeight: '800', color: colors.emerald600 },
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
    subtitle: { fontSize: 14, color: colors.textGray, textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 16 },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.lg },
    statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
    statusText: { fontSize: 12, color: colors.textGray, fontWeight: '600', flexShrink: 1 },
    previewSection: {
      width: '100%',
      marginTop: spacing.xl,
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: colors.rose200,
      gap: 6,
    },
    previewTitle: { fontSize: 13, fontWeight: '800', color: colors.textDark, marginBottom: 4 },
    previewGroup: { fontSize: 11, fontWeight: '700', color: colors.textGray, marginTop: 8, marginBottom: 2 },
    previewChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderRadius: radius.lg,
      backgroundColor: colors.rose50,
    },
    previewAvatar: {
      width: 36, height: 36, borderRadius: 18,
      backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    },
    previewAvatarText: { color: '#fff', fontWeight: '800', fontSize: 14 },
    previewName: { fontSize: 13, fontWeight: '700', color: colors.textDark },
    previewId: { fontSize: 11, color: colors.textLight, marginTop: 1 },
    genderPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
    genderPillText: { fontSize: 10, fontWeight: '800' },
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
