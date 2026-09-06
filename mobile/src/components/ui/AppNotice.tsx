import React, { useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet, ViewStyle } from 'react-native';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { colors, radius, spacing } from '../../theme';
import { a11yErrorProps } from '../../utils/a11y';

export type NoticeVariant = 'error' | 'success' | 'info';

interface Props {
  message: string;
  variant?: NoticeVariant;
  visible?: boolean;
  style?: ViewStyle;
  onHide?: () => void;
  autoHideMs?: number;
}

const VARIANTS = {
  error: {
    bg: '#fff1f2',
    border: '#fecdd3',
    text: '#be123c',
    icon: AlertCircle,
  },
  success: {
    bg: '#f0fdf4',
    border: '#bbf7d0',
    text: '#047857',
    icon: CheckCircle2,
  },
  info: {
    bg: '#fff7ed',
    border: '#fed7aa',
    text: '#c2410c',
    icon: Info,
  },
};

export default function AppNotice({
  message,
  variant = 'error',
  visible = true,
  style,
  onHide,
  autoHideMs = 0,
}: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-8)).current;
  const cfg = VARIANTS[variant];
  const Icon = cfg.icon;

  useEffect(() => {
    if (!message || !visible) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: -8, duration: 180, useNativeDriver: true }),
      ]).start();
      return;
    }

    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 6 }),
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();

    if (autoHideMs > 0 && onHide) {
      const t = setTimeout(onHide, autoHideMs);
      return () => clearTimeout(t);
    }
  }, [message, visible, autoHideMs, onHide, opacity, translateY]);

  if (!message || !visible) return null;

  return (
    <Animated.View
      accessibilityRole={variant === 'error' ? 'alert' : 'text'}
      {...(variant === 'error' ? a11yErrorProps() : {})}
      accessibilityLabel={message}
      style={[
        styles.wrap,
        {
          backgroundColor: cfg.bg,
          borderColor: cfg.border,
          opacity,
          transform: [{ translateY }],
        },
        style,
      ]}
    >
      <Icon size={16} color={cfg.text} />
      <Text style={[styles.text, { color: cfg.text }]}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  text: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
});
