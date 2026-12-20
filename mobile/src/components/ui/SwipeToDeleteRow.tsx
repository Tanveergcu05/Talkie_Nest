import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Text } from './AppText';
import { Trash2 } from 'lucide-react-native';
import { fontSizes } from '../../theme';

/**
 * Swipe a row left to reveal a Delete action (report P1-9).
 *
 * Built on React Native's own PanResponder + Animated (native driver), so it
 * needs no extra native module and stays light on low-end Android phones.
 * The row is "controlled": the parent decides which row is open, so only one
 * row can be open at a time.
 */

const ACTION_WIDTH = 84;
const OPEN_THRESHOLD = ACTION_WIDTH * 0.45;

interface Props {
  children: React.ReactNode;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  deleteLabel: string;
  /** Style for the sliding row (background, radius, padding). */
  style?: StyleProp<ViewStyle>;
  /** Style for the outer wrapper (margins). */
  containerStyle?: StyleProp<ViewStyle>;
  actionColor: string;
  borderRadius?: number;
}

export default function SwipeToDeleteRow({
  children, isOpen, onOpenChange, onDelete, deleteLabel, style, containerStyle, actionColor, borderRadius = 0,
}: Props) {
  const translateX = useRef(new Animated.Value(0)).current;
  // Keep the red layer invisible until the row moves, so it never peeks out
  // around rounded corners and the parent can keep its card shadow.
  const actionOpacity = translateX.interpolate({
    inputRange: [-12, 0],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const isOpenRef = useRef(isOpen);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const animateTo = (toValue: number) => {
    Animated.spring(translateX, {
      toValue,
      useNativeDriver: true,
      bounciness: 0,
      speed: 18,
    }).start();
  };

  useEffect(() => {
    isOpenRef.current = isOpen;
    animateTo(isOpen ? -ACTION_WIDTH : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const panResponder = useMemo(() => PanResponder.create({
    // Only claim clear horizontal drags so vertical list scrolling stays smooth.
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => {
      const base = isOpenRef.current ? -ACTION_WIDTH : 0;
      const next = Math.min(0, Math.max(-ACTION_WIDTH * 1.3, base + g.dx));
      translateX.setValue(next);
    },
    onPanResponderRelease: (_e, g) => {
      const base = isOpenRef.current ? -ACTION_WIDTH : 0;
      const end = base + g.dx;
      const open = end < -OPEN_THRESHOLD || g.vx < -0.5;
      const shouldOpen = g.vx > 0.5 ? false : open;
      animateTo(shouldOpen ? -ACTION_WIDTH : 0);
      if (shouldOpen !== isOpenRef.current) onOpenChangeRef.current(shouldOpen);
    },
    onPanResponderTerminate: () => {
      animateTo(isOpenRef.current ? -ACTION_WIDTH : 0);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [translateX]);

  return (
    <View style={[styles.wrap, { borderRadius }, containerStyle]}>
      <Animated.View
        style={[styles.actionLayer, { backgroundColor: actionColor, borderRadius, opacity: actionOpacity }]}
        pointerEvents={isOpen ? 'box-none' : 'none'}
      >
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => {
            onOpenChange(false);
            onDelete();
          }}
          accessibilityRole="button"
          accessibilityLabel={deleteLabel}
          // Hidden from screen readers while closed; they use the row's delete action instead.
          accessibilityElementsHidden={!isOpen}
          importantForAccessibility={isOpen ? 'auto' : 'no-hide-descendants'}
        >
          <Trash2 size={20} color="#fff" />
          <Text style={styles.actionText}>Delete</Text>
        </TouchableOpacity>
      </Animated.View>
      <Animated.View
        style={[style, { borderRadius, transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  actionLayer: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'stretch',
  },
  actionBtn: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  actionText: { color: '#fff', fontSize: fontSizes.xs, fontWeight: '800' },
});
