import React, { useEffect, useRef, useState } from 'react';

import { View, Text, StyleSheet, Animated, Easing } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { Compass, Radio, Users, Zap } from 'lucide-react-native';

import { colors, spacing, typography } from '../theme';

import GradientButton from './ui/GradientButton';
import AppBrandLogo from './ui/AppBrandLogo';

import {

  connectSocket, joinQueue, leaveQueue, onSocket, offSocket, getSocket,

} from '../services/socketService';

import {

  MatchResult, joinMatchQueue, cancelMatchQueue, isMatchResult,

  requestAiFallback,

} from '../services/matchApi';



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



export default function SearchingScreen({ onCancel, onMatched, interests, onlineCount = 0 }: Props) {

  const pulse1 = useRef(new Animated.Value(0)).current;

  const pulse2 = useRef(new Animated.Value(0)).current;

  const pulse3 = useRef(new Animated.Value(0)).current;

  const spin = useRef(new Animated.Value(0)).current;

  const fadeIn = useRef(new Animated.Value(0)).current;

  const matchedRef = useRef(false);

  const cancelledRef = useRef(false);

  const aiTriedRef = useRef(false);
  const pollFailsRef = useRef(0);
  const liveCountRef = useRef(onlineCount);
  const [statusText, setStatusText] = useState('Looking for someone online...');
  const [liveCount, setLiveCount] = useState(onlineCount);
  const [restrictedMessage, setRestrictedMessage] = useState<string | null>(null);

  useEffect(() => {
    liveCountRef.current = liveCount;
  }, [liveCount]);

  useEffect(() => {
    if (onlineCount > 0) setLiveCount(onlineCount);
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



    Animated.parallel([

      makePulse(pulse1, 0),

      makePulse(pulse2, 600),

      makePulse(pulse3, 1200),

      Animated.loop(

        Animated.timing(spin, { toValue: 1, duration: 8000, easing: Easing.linear, useNativeDriver: true }),

      ),

      Animated.timing(fadeIn, { toValue: 1, duration: 600, useNativeDriver: true }),

    ]).start();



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

    const onRestricted = (data: { message?: string }) => {
      setRestrictedMessage(data.message || 'Your account is restricted due to reports from other users.');
    };



    let pollTimer: ReturnType<typeof setInterval> | null = null;

    let aiTimer: ReturnType<typeof setTimeout> | null = null;



    const tryAiConnect = async () => {
      if (matchedRef.current || cancelledRef.current || aiTriedRef.current) return;
      // Prefer real people whenever another searcher can pair; AI only when still alone.
      // Do NOT gate on total onlineCount — busy matched users stay "online" but cannot pair.
      if (!getSocket()?.connected) return;

      aiTriedRef.current = true;
      setStatusText('Connecting you with someone...');

      try {
        // Re-join first so the server can still pair if a real peer arrived; else AI after timeout
        const queued = await joinMatchQueue(getSocket()?.id);
        if (isMatchResult(queued) && isValidMatch(queued)) {
          finish(queued);
          return;
        }
        const result = await requestAiFallback();
        if (isValidMatch(result)) finish(result);
      } catch {
        // Keep waiting — do not fall back to offline fake chat while server is reachable
      }
    };



    const run = async () => {

      try {

        setStatusText('Connecting...');

        await connectSocket();

        if (cancelledRef.current) return;



        onSocket('match_found', onMatch as (...args: unknown[]) => void);

        onSocket('presence_update', onPresence as (...args: unknown[]) => void);

        onSocket('account_restricted', onRestricted as (...args: unknown[]) => void);

        setStatusText('Looking for someone...');

        joinQueue();



        aiTimer = setTimeout(() => {
          tryAiConnect();
        }, AI_FALLBACK_MS);

      } catch {

        setStatusText('Connecting to server...');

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

            setStatusText('Looking for someone...');

          }

        } catch (err) {

          const msg = err instanceof Error ? err.message : '';
          if (msg.toLowerCase().includes('restricted')) {
            setRestrictedMessage(msg);
            return;
          }

          pollFailsRef.current += 1;
          setStatusText(pollFailsRef.current >= 5
            ? 'Cannot reach the server — check your internet connection'
            : 'Reconnecting...');

        }

      }, 2000);

    };



    run();



    return () => {

      cancelledRef.current = true;

      if (pollTimer) clearInterval(pollTimer);

      if (aiTimer) clearTimeout(aiTimer);

      offSocket('match_found', onMatch as (...args: unknown[]) => void);

      offSocket('presence_update', onPresence as (...args: unknown[]) => void);

      offSocket('account_restricted', onRestricted as (...args: unknown[]) => void);

      leaveQueue();

      cancelMatchQueue().catch(() => {});

    };

  }, [onMatched, pulse1, pulse2, pulse3, spin, fadeIn, interests]);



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



  if (restrictedMessage) {
    return (
      <LinearGradient colors={[colors.welcomeBgTop, colors.welcomeBgBottom]} style={styles.root}>
        <View style={styles.header}>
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

  return (

    <LinearGradient colors={[colors.welcomeBgTop, colors.welcomeBgBottom]} style={styles.root}>

      <View style={styles.header}>
        <AppBrandLogo variant="header" />
      </View>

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

          {renderRing(pulse1, 220)}

          {renderRing(pulse2, 280)}

          {renderRing(pulse3, 340)}

          <LinearGradient colors={[colors.primaryLight, colors.primary]} style={styles.compassCircle}>

            <Animated.View style={{ transform: [{ rotate: spinInterpolate }] }}>

              <Compass size={48} color="#fff" />

            </Animated.View>

            <View style={styles.liveBadge}>

              <Radio size={10} color={colors.emerald400} />

            </View>

          </LinearGradient>

        </View>



        <Text style={styles.title}>Scanning the Nest...</Text>

        <Text style={styles.subtitle}>

          Looking for someone to chat with...

        </Text>



        <View style={styles.statusRow}>

          <View style={styles.statusDot} />

          <Text style={styles.statusText}>{statusText}</Text>

        </View>



        <GradientButton label="Cancel Search" variant="outline" onPress={handleCancel} style={styles.cancelBtn} />

      </Animated.View>

    </LinearGradient>

  );

}



const styles = StyleSheet.create({

  root: { flex: 1 },

  header: {
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(243,244,246,0.9)',
  },

  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },

  onlineBanner: {

    flexDirection: 'row', alignItems: 'center', gap: 8,

    backgroundColor: colors.white, paddingHorizontal: 16, paddingVertical: 10,

    borderRadius: 999, marginBottom: spacing.lg,

    borderWidth: 1, borderColor: colors.rose200,

    shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 },

    shadowOpacity: 0.08, shadowRadius: 12, elevation: 3,

  },

  onlineText: { fontSize: 13, color: colors.textGray, fontWeight: '600' },

  onlineNum: { fontWeight: '800', color: colors.primary },

  livePill: {

    flexDirection: 'row', alignItems: 'center', gap: 3,

    backgroundColor: '#ecfdf5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,

  },

  liveText: { fontSize: 9, fontWeight: '800', color: colors.emerald600 },

  radarWrap: { width: 340, height: 340, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xl },

  ring: {

    position: 'absolute',

    borderWidth: 2,

    borderColor: 'rgba(255,76,98,0.25)',

  },

  compassCircle: {

    width: 100, height: 100, borderRadius: 50,

    alignItems: 'center', justifyContent: 'center',

    shadowColor: colors.primary,

    shadowOffset: { width: 0, height: 8 },

    shadowOpacity: 0.3,

    shadowRadius: 16,

    elevation: 8,

  },

  liveBadge: {

    position: 'absolute', bottom: 4, right: 4,

    width: 22, height: 22, borderRadius: 11,

    backgroundColor: colors.white,

    alignItems: 'center', justifyContent: 'center',

  },

  title: { ...typography.title, color: colors.textDark, textAlign: 'center' },

  subtitle: { fontSize: 14, color: colors.textGray, textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 16 },

  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.xl },

  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },

  statusText: { fontSize: 12, color: colors.textGray, fontWeight: '600' },

  cancelBtn: { marginTop: spacing.xxl, width: '100%' },

});

