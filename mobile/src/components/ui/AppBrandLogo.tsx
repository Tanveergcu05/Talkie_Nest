import React from 'react';
import { View, Image, StyleSheet, ViewStyle } from 'react-native';
import { Text } from './AppText';
import { fontSizes } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

/**
 * Nest mark only (transparent PNG). Prefer this over logo.png which has a black
 * plate and reads as “name only” on light screens when the graphic is hard to see.
 */
const LOGO_MARK = require('../../../assets/logo-mark.png');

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
 * - header: nest mark + "TalkieNest" (top bar)
 * - full: large nest mark + name (welcome / about / loading)
 * - mark: nest icon only
 */
export default function AppBrandLogo({
  variant,
  width,
  height,
  showText = false,
  style,
}: Props) {
  const { colors } = useAppTheme();
  const mode: BrandLogoVariant = variant ?? (showText ? 'full' : 'header');

  if (mode === 'header') {
    const markH = height ?? 28;
    const markW = width ?? Math.round(markH * MARK_ASPECT);
    return (
      <View style={[styles.headerRow, style]} pointerEvents="none">
        <Image
          source={LOGO_MARK}
          style={{ width: markW, height: markH }}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="TalkieNest logo"
        />
        <Text style={[styles.headerName, { color: colors.textDark }]} numberOfLines={1}>
          TalkieNest
        </Text>
      </View>
    );
  }

  if (mode === 'full') {
    const markW = width ?? 168;
    const markH = height ?? Math.round(markW / MARK_ASPECT);
    return (
      <View style={[styles.fullWrap, style]} pointerEvents="none">
        <Image
          source={LOGO_MARK}
          style={{ width: markW, height: markH }}
          resizeMode="contain"
          accessibilityRole="image"
          accessibilityLabel="TalkieNest"
        />
        <Text style={[styles.fullName, { color: colors.textDark }]}>TalkieNest</Text>
      </View>
    );
  }

  // mark only
  let w = width;
  let h = height;
  if (w && !h) h = w / MARK_ASPECT;
  else if (h && !w) w = h * MARK_ASPECT;
  else if (!w && !h) {
    w = 120;
    h = w / MARK_ASPECT;
  }

  return (
    <View style={[styles.wrap, { width: w, height: h }, style]} pointerEvents="none">
      <Image
        source={LOGO_MARK}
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
    overflow: 'visible',
  },
  fullWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    backgroundColor: 'transparent',
    gap: 10,
  },
  fullName: {
    fontSize: fontSizes.xxl,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'visible',
  },
  headerName: {
    fontSize: fontSizes.lg,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
});
