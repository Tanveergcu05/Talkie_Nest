import React from 'react';
import { View, Image, StyleSheet, ViewStyle } from 'react-native';

const LOGO_SOURCE = require('../../../assets/logo.png');
const LOGO_ASPECT = 315 / 304;

interface Props {
  width?: number;
  height?: number;
  /** Kept for compatibility — logo image always includes the wordmark. */
  showText?: boolean;
  style?: ViewStyle;
}

export default function AppBrandLogo({
  width,
  height,
  style,
}: Props) {
  let w = width;
  let h = height;
  if (w && !h) h = w / LOGO_ASPECT;
  else if (h && !w) w = h * LOGO_ASPECT;
  else if (!w && !h) {
    w = 200;
    h = w / LOGO_ASPECT;
  }

  return (
    <View style={[styles.wrap, style]}>
      <Image
        source={LOGO_SOURCE}
        style={{ width: w, height: h }}
        resizeMode="contain"
        accessibilityLabel="Talkie Nest logo"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
});
