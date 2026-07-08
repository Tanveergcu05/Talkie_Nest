import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Play } from 'lucide-react-native';

interface Props {
  uri: string;
  style?: ViewStyle;
  resizeMode?: 'cover' | 'contain';
  useNativeControls?: boolean;
  isLooping?: boolean;
  shouldPlay?: boolean;
}

/** Video preview placeholder — native expo-av removed due to JSI crash on device. */
export default function AvVideo(props: Props) {
  return (
    <View style={[props.style, styles.placeholder]}>
      <Play size={40} color="#fff" fill="#fff" />
      <Text style={styles.label}>Video ready</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: { color: '#e2e8f0', fontSize: 13, fontWeight: '700' },
});
