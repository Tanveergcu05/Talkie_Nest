import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, ViewStyle } from 'react-native';
import { Text } from './AppText';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { themedStyles, type AppColorPalette, radius, spacing, fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

export type NoticeVariant = 'error' | 'success' | 'info';

interface Props {
  message: string;
  variant?: NoticeVariant;
  visible?: boolean;
  style?: ViewStyle;
  onHide?: () => void;
  autoHideMs?: number;
}

const ICONS = { error: AlertCircle, success: CheckCircle2, info: Info };

function toneFor(variant: NoticeVariant, colors: AppColorPalette) {
  if (variant === 'error') return { bg: colors.dangerBg, border: colors.dangerBorder, text: colors.dangerText };
  if (variant === 'success') return { bg: colors.successBg, border: colors.successBorder, text: colors.successText };
  return { bg: colors.mutedBg, border: colors.border, text: colors.textDark };
}

export default function AppNotice({
  message,
  variant = 'error',
  visible = true,
  style,
  onHide,
  autoHideMs = 0,
}: Props) {
  const { colors } = useAppTheme();
  const styles = createStyles(colors);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-8)).current;
  const cfg = toneFor(variant, colors);
  const Icon = ICONS[variant];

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

const createStyles = themedStyles((colors: AppColorPalette) => StyleSheet.create({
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
    fontSize: fontSizes.xs,
    fontWeight: '600',
    lineHeight: 17,
  },
}));
