import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Heart, X } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../../theme';

interface Props {
  isSafeZone: boolean;
  onSkip: () => void;
  onAgree: () => void;
}

export default function ActionControlBar({ isSafeZone, onSkip, onAgree }: Props) {
  if (isSafeZone) return null;

  return (
    <View style={styles.bar}>
      <TouchableOpacity style={styles.skipBtn} onPress={onSkip} activeOpacity={0.8}>
        <X size={16} color={colors.primary} strokeWidth={3} />
        <Text style={styles.skipText}>SKIP FRIEND</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onAgree} activeOpacity={0.9} style={styles.agreeWrap}>
        <LinearGradient colors={['#ff6a50', '#ff4260']} style={styles.agreeBtn}>
          <Heart size={16} color="#fff" fill="#fff" />
          <Text style={styles.agreeText}>AGREE TO CONTINUE</Text>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', bottom: 80, left: 16, right: 16,
    flexDirection: 'row', gap: 12,
  },
  skipBtn: {
    flex: 1, height: 44, backgroundColor: '#151d2a', borderRadius: 999,
    borderWidth: 1, borderColor: '#374151',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  skipText: { fontSize: 11, fontWeight: '700', color: colors.textGray },
  agreeWrap: { flex: 1 },
  agreeBtn: {
    height: 44, borderRadius: 999,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  agreeText: { fontSize: 11, fontWeight: '700', color: '#fff' },
});
