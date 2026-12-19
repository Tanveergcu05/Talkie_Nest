import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';

interface Props {
  color: string;
  size?: number;
}

const DURATION = 360;

function Dot({ color, size, delay, reduceMotion }: { color: string; size: number; delay: number; reduceMotion: boolean }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 0.5;
      return;
    }
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: DURATION, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: DURATION, easing: Easing.in(Easing.quad) }),
          // short rest so the three dots read as a wave
          withTiming(0, { duration: DURATION }),
        ),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(progress);
  }, [delay, progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + progress.value * 0.65,
    transform: [{ translateY: -progress.value * (size * 0.6) }],
  }));

  return (
    <Animated.View
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
        style,
      ]}
    />
  );
}

/** Three bouncing dots, animated on the UI thread (Reanimated). */
export default function TypingDots({ color, size = 6 }: Props) {
  const reduceMotion = useReducedMotion();
  return (
    <View style={[styles.row, { height: size * 2, gap: size * 0.7 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Dot color={color} size={size} delay={0} reduceMotion={reduceMotion} />
      <Dot color={color} size={size} delay={DURATION / 3} reduceMotion={reduceMotion} />
      <Dot color={color} size={size} delay={(DURATION * 2) / 3} reduceMotion={reduceMotion} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
});
