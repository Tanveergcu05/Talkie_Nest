import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useReducedMotion } from 'react-native-reanimated';

/** One mark for every second of a new chat. */
const MARKS = 90;

function marks(size: number, from: number, to: number, length: number): string {
  const c = size / 2;
  const outer = c - 2;
  let d = '';
  for (let i = from; i < to; i++) {
    const a = (i / MARKS) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a);
    const y = Math.sin(a);
    d += `M${(c + x * outer).toFixed(1)} ${(c + y * outer).toFixed(1)}L${(c + x * (outer - length)).toFixed(1)} ${(c + y * (outer - length)).toFixed(1)}`;
  }
  return d;
}

interface Props {
  size: number;
  color: string;
  trackColor: string;
  /** How many of the 90 marks are lit. */
  lit: number;
  /** Turns slowly while the app is searching. */
  spinning?: boolean;
  children?: React.ReactNode;
}

/** The 90-second dial: TalkieNest's own mark on the home and searching screens. */
export default function SecondsRing({ size, color, trackColor, lit, spinning, children }: Props) {
  const reduceMotion = useReducedMotion();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!spinning || reduceMotion) return undefined;
    const loop = Animated.loop(
      Animated.timing(turn, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => { loop.stop(); turn.setValue(0); };
  }, [spinning, reduceMotion, turn]);

  const length = Math.round(size * 0.065);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Path d={marks(size, 0, MARKS, length)} stroke={trackColor} strokeWidth={2} strokeLinecap="round" />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]} pointerEvents="none">
        <Svg width={size} height={size}>
          <Path d={marks(size, 0, Math.max(0, Math.min(MARKS, Math.round(lit))), length)} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
