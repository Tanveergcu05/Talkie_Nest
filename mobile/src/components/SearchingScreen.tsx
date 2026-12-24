import React, { useEffect, useRef, useState, useMemo } from 'react';
import { onlineRange } from '../utils/onlineRange';
import {
  View,
  StyleSheet,
  Animated,
  ScrollView,
} from 'react-native';
import { Text } from './ui/AppText';
import { strings } from '../i18n/strings';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { spacing, typography, type AppColorPalette, fontSizes } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import GradientButton from './ui/GradientButton';
import SecondsRing from './ui/SecondsRing';
import AppBrandLogo from './ui/AppBrandLogo';
import {
  connectSocket, joinQueue, leaveQueue, onSocket, offSocket, getSocket,
} from '../services/socketService';
import {
  MatchResult, joinMatchQueue, cancelMatchQueue, isMatchResult,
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
  return result.mode === 'p2p' && !!result.peer?.id;
}

export default function SearchingScreen({ onCancel, onMatched, onlineCount = 0 }: Props) {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const fadeIn = useRef(new Animated.Value(0)).current;
  const matchedRef = useRef(false);
  const cancelledRef = useRef(false);
  const pollFailsRef = useRef(0);
  const [statusText, setStatusText] = useState(strings.searching.lookingOnline);
  const [liveCount, setLiveCount] = useState(onlineCount);
  const [restrictedMessage, setRestrictedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof onlineCount === 'number') setLiveCount(onlineCount);
  }, [onlineCount]);

  useEffect(() => {
    const fade = Animated.timing(fadeIn, { toValue: 1, duration: 400, useNativeDriver: true });
    fade.start();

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
              prev === strings.common.connecting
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
      fade.stop();
      if (pollTimer) clearInterval(pollTimer);
      offSocket('match_found', onMatch as (...args: unknown[]) => void);
      offSocket('presence_update', onPresence as (...args: unknown[]) => void);
      offSocket('account_restricted', onRestricted as (...args: unknown[]) => void);
      leaveQueue();
      cancelMatchQueue().catch(() => {});
    };
  }, [onMatched, fadeIn]);

  const handleCancel = () => {
    cancelledRef.current = true;
    leaveQueue();
    cancelMatchQueue().catch(() => {});
    onCancel();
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
          <SecondsRing size={240} color={colors.primary} trackColor={colors.rose200} lit={26} spinning>
            {onlineRange(liveCount) ? (
              <>
                <Text style={styles.count} maxFontSizeMultiplier={1}>{onlineRange(liveCount)}</Text>
                <Text style={styles.countLabel} maxFontSizeMultiplier={1}>{strings.searching.usersOnline}</Text>
              </>
            ) : <AppBrandLogo variant="mark" width={96} />}
          </SecondsRing>

          <Text style={styles.title}>{strings.searching.title}</Text>
          <Text style={styles.subtitle}>{strings.searching.subtitle}</Text>

          <Text style={styles.statusText} accessibilityLiveRegion="polite">{statusText}</Text>
        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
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
    },
    scrollContent: { flexGrow: 1, paddingBottom: spacing.md },
    content: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      width: '100%',
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.md,
      paddingBottom: spacing.md,
    },
    count: { fontSize: fontSizes.xxl, fontWeight: '800', color: colors.textDark, fontVariant: ['tabular-nums'] },
    countLabel: { fontSize: fontSizes.xs, color: colors.textGray, marginTop: 2 },
    title: { ...typography.title, letterSpacing: -0.4, color: colors.textDark, textAlign: 'center', marginTop: spacing.xxl },
    subtitle: { fontSize: fontSizes.sm, color: colors.textGray, textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 16 },
    statusText: { fontSize: fontSizes.sm, color: colors.textGray, marginTop: spacing.lg, textAlign: 'center' },
    cancelBtn: { marginTop: spacing.xl, width: '100%' },
    footer: {
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.sm,
      gap: spacing.sm,
    },
    footerBtn: { width: '100%' },
  });
}
