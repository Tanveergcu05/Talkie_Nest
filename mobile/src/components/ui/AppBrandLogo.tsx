import React from 'react';
import { View, Image, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors } from '../../theme';

/** Full brand lockup — nest graphic + TALKIE NEST wordmark. */
const LOGO_FULL = require('../../../assets/logo.png');
/** Nest mark only (no wordmark). */
const LOGO_MARK = require('../../../assets/logo-mark.png');

const FULL_ASPECT = 711 / 695;
const MARK_ASPECT = 711 / 600;

export type BrandLogoVariant = 'header' | 'full' | 'mark';

interface Props {
  variant?: BrandLogoVariant;
  width?: number;
  height?: number;
  /** @deprecated Use variant="full" instead. */
  showText?: boolean;
  style?: ViewStyle;
}

/**
 * Brand logo for TalkieNest.
 * - header: nest icon + "TalkieNest" (top bar)
 * - full: complete logo image with built-in wordmark
 * - mark: nest icon only
 */
export default function AppBrandLogo({
  variant,
  width,
  height,
  showText = false,
  style,
}: Props) {
  const mode: BrandLogoVariant = variant ?? (showText ? 'full' : 'header');

  if (mode === 'header') {
    const markH = height ?? 36;
    const markW = width ?? markH * MARK_ASPECT;
    return (
      <View style={[styles.headerRow, style]} pointerEvents="none">
        <Image
          source={LOGO_MARK}
          style={{ width: markW, height: markH }}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="TalkieNest logo"
        />
        <Text style={styles.headerName} numberOfLines={1}>
          TalkieNest
        </Text>
      </View>
    );
  }

  const source = mode === 'full' ? LOGO_FULL : LOGO_MARK;
  const aspect = mode === 'full' ? FULL_ASPECT : MARK_ASPECT;

  let w = width;
  let h = height;
  if (w && !h) h = w / aspect;
  else if (h && !w) w = h * aspect;
  else if (!w && !h) {
    w = mode === 'full' ? 180 : 120;
    h = w / aspect;
  }

  return (
    <View style={[styles.wrap, { width: w, height: h }, style]} pointerEvents="none">
      <Image
        source={source}
        style={{ width: w, height: h }}
        resizeMode="contain"
        accessibilityRole="image"
        accessibilityLabel="TalkieNest"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    backgroundColor: 'transparent',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerName: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.2,
  },
});
