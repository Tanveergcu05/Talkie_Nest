import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, radius, shadows } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'dark';
  style?: ViewStyle;
  textStyle?: TextStyle;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export default function GradientButton({
  label,
  onPress,
  variant = 'primary',
  style,
  textStyle,
  disabled,
  accessibilityLabel,
}: Props) {
  const { colors: theme } = useAppTheme();
  const a11y = accessibilityLabel ?? label;

  if (variant === 'outline') {
    return (
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        style={[
          styles.outline,
          { borderColor: theme.rose200, backgroundColor: theme.card },
          disabled && styles.disabled,
          style,
        ]}
      >
        <Text style={[styles.outlineText, { color: theme.accent }, textStyle]}>{label}</Text>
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
        style={[styles.dark, disabled && styles.disabled, style]}
      >
        <Text style={[styles.darkText, textStyle]}>{label}</Text>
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
      style={[shadows.button, style]}
    >
      <LinearGradient
        colors={[colors.primaryLight, colors.primaryDark]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.primary, disabled && styles.disabled]}
      >
        <Text style={[styles.primaryText, textStyle]}>{label}</Text>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  primary: {
    height: 52,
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
  outline: {
    height: 52,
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
    height: 44,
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
