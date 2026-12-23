import React, { useEffect } from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Text } from '../ui/AppText';
import { useVideoPlayer, VideoView, VideoContentFit } from 'expo-video';
import { Play } from 'lucide-react-native';
import { mediaUrl } from '../../utils/mediaUrl';
import { fontSizes } from '../../theme';

interface Props {
  uri: string;
  style?: ViewStyle;
  resizeMode?: 'cover' | 'contain';
  useNativeControls?: boolean;
  isLooping?: boolean;
  shouldPlay?: boolean;
}

export default function AvVideo({
  uri,
  style,
  resizeMode = 'cover',
  useNativeControls = true,
  isLooping = false,
  shouldPlay = false,
}: Props) {
  const player = useVideoPlayer(mediaUrl(uri) ?? null, (p) => {
    p.loop = isLooping;
    if (shouldPlay) p.play();
  });

  useEffect(() => {
    if (shouldPlay) player.play();
    else player.pause();
  }, [shouldPlay, player]);

  if (!uri) {
    return (
      <View style={[style, styles.fallback]}>
        <Play size={40} color="#fff" fill="#fff" />
        <Text style={styles.label}>Video unavailable</Text>
      </View>
    );
  }

  const contentFit: VideoContentFit = resizeMode === 'contain' ? 'contain' : 'cover';

  return (
    <VideoView
      style={style}
      player={player}
      allowsPictureInPicture={false}
      allowsVideoFrameAnalysis={false}
      nativeControls={useNativeControls}
      contentFit={contentFit}
      fullscreenOptions={{ enable: false }}
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: { color: '#e2e8f0', fontSize: fontSizes.sm, fontWeight: '700' },
});
