import React from 'react';
import { View, Image, Pressable, StyleSheet, ImageStyle, StyleProp, ViewStyle } from 'react-native';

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
  return (
    <View style={[styles.wrap, containerStyle]} collapsable={false}>
      <View pointerEvents="none">
        <Image
          source={{ uri }}
          style={style}
          resizeMode={resizeMode}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          fadeDuration={0}
        />
      </View>
      <Pressable
        style={styles.shield}
        onPress={onPress}
        disabled={!onPress}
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
  shield: {
    ...StyleSheet.absoluteFill,
  },
});
