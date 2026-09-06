import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, shadows } from '../../theme';
import { BUTTON_GRADIENT, BUTTON_HEIGHT } from '../../theme/buttons';
import { useAppTheme } from '../../context/ThemeContext';
import { MAX_FONT_CHROME } from '../../utils/a11y';

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'dark';
  /** md = 52 (default), sm = 40 — both capsule. */
  size?: 'sm' | 'md';
  style?: ViewStyle;
  textStyle?: TextStyle;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export default function GradientButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  style,
  textStyle,
  disabled,
  accessibilityLabel,
}: Props) {
  const { colors: theme } = useAppTheme();
  const a11y = accessibilityLabel ?? label;
  const height = BUTTON_HEIGHT[size];

  if (variant === 'outline') {
    return (
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityState={{ disabled: !!disabled }}
        style={[
          styles.outline,
          { height, borderColor: theme.primary, backgroundColor: theme.card },
          disabled && styles.disabled,
          style,
        ]}
      >
        <Text style={[styles.outlineText, { color: theme.primary }, textStyle]} maxFontSizeMultiplier={MAX_FONT_CHROME}>{label}</Text>
      </TouchableOpacity>
    );
  }

  if (variant === 'dark') {
    return (
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityState={{ disabled: !!disabled }}
        style={[styles.dark, { height: 44 }, disabled && styles.disabled, style]}
      >
        <Text style={[styles.darkText, textStyle]} maxFontSizeMultiplier={MAX_FONT_CHROME}>{label}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled }}
      style={[shadows.button, style]}
    >
      <LinearGradient
        colors={[...BUTTON_GRADIENT]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.primary, { height }, disabled && styles.disabled]}
      >
        <Text style={[styles.primaryText, size === 'sm' && styles.primaryTextSm, textStyle]} maxFontSizeMultiplier={MAX_FONT_CHROME}>{label}</Text>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  primary: {
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  primaryText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 15,
    letterSpacing: 0.3,
  },
  primaryTextSm: {
    fontSize: 13,
  },
  outline: {
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  outlineText: {
    fontWeight: '700',
    fontSize: 15,
  },
  dark: {
    borderRadius: radius.full,
    backgroundColor: '#151d2a',
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  darkText: {
    color: colors.textGray,
    fontWeight: '700',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  disabled: { opacity: 0.5 },
});
