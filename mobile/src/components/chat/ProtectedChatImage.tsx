import React, { useEffect, useState } from 'react';
import { View, Image, Pressable, StyleSheet, ImageStyle, StyleProp, ViewStyle } from 'react-native';
import { ImageOff } from 'lucide-react-native';
import { mediaUrl } from '../../utils/mediaUrl';
import { strings } from '../../i18n/strings';

interface Props {
  uri: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
  onPress?: () => void;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Chat photos: no long-press save/share. Screenshots blocked via useChatScreenProtection.
 */
export default function ProtectedChatImage({
  uri,
  style,
  resizeMode = 'cover',
  onPress,
  containerStyle,
}: Props) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);

  if (failed) {
    // Offline, or the photo was deleted.
    return (
      <Pressable
        style={[style as StyleProp<ViewStyle>, styles.failed]}
        onPress={() => setFailed(false)}
        accessibilityRole="button"
        accessibilityLabel={strings.a11y.reloadPhoto}
      >
        <ImageOff size={28} color="#94a3b8" />
      </Pressable>
    );
  }

  return (
    <View style={[styles.wrap, containerStyle]} collapsable={false}>
      <Image
        source={{ uri: mediaUrl(uri) }}
        onError={() => setFailed(true)}
        style={style}
        resizeMode={resizeMode}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        fadeDuration={0}
      />
      <Pressable
        style={styles.shield}
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'imagebutton' : 'image'}
        accessibilityLabel={strings.a11y.openPhoto}
        onLongPress={() => { /* blocked — cannot save / share chat photos */ }}
        delayLongPress={180}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    overflow: 'hidden',
  },
  failed: { backgroundColor: '#1e293b', alignItems: 'center', justifyContent: 'center' },
  shield: {
    ...StyleSheet.absoluteFill,
  },
});
