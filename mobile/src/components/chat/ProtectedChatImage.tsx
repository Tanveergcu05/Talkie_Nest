import React from 'react';
import { View, Image, Pressable, StyleSheet, ImageStyle, StyleProp, ViewStyle } from 'react-native';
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
  return (
    <View style={[styles.wrap, containerStyle]} collapsable={false}>
      <Image
        source={{ uri }}
        style={style}
        resizeMode={resizeMode}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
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
  shield: {
    ...StyleSheet.absoluteFillObject,
  },
});
