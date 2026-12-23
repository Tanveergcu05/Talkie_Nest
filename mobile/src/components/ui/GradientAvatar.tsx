import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from './AppText';
import { MAX_FONT_SCALE_TIGHT } from '../../theme';
import { mediaUrl } from '../../utils/mediaUrl';
import { avatarGradient, avatarInitial } from '../../utils/avatarGradient';

interface Props {
  /** Stable user id (Talkie ID / uid). Picks the gradient. Falls back to `name`. */
  id?: string | null;
  name?: string | null;
  uri?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/** Photo if there is one, otherwise the user's initial on their own gradient (report P2-15). */
export function GradientAvatar({ id, name, uri, size = 44, style }: Props) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  if (uri && !failed) {
    return <Image source={{ uri: mediaUrl(uri) }} onError={() => setFailed(true)} style={[box, style as never]} accessibilityIgnoresInvertColors />;
  }
  const colors = avatarGradient(id || name);
  return (
    <LinearGradient
      colors={colors as unknown as [string, string]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[box, styles.center, style]}
    >
      <Text
        style={[styles.initial, { fontSize: Math.round(size * 0.4) }]}
        maxFontSizeMultiplier={MAX_FONT_SCALE_TIGHT}
      >
        {avatarInitial(name)}
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#ffffff', fontWeight: '800' },
});
