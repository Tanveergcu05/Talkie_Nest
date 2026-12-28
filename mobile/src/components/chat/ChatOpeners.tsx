import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from '../ui/AppText';
import type { ChatTheme } from '../../theme/chatThemes';
import { fontSizes, radius, spacing } from '../../theme';

interface Props {
  theme: ChatTheme;
  openers: string[];
  onPick: (text: string) => void;
}

/** Shown until the first message: 90 seconds are short to think of one. */
export default function ChatOpeners({ theme, openers, onPick }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: theme.mutedText }]}>Say hello. Tap one to use it:</Text>
      {openers.map((text) => (
        <TouchableOpacity
          key={text}
          onPress={() => onPick(text)}
          accessibilityRole="button"
          style={[styles.opener, { backgroundColor: theme.peerBubble, borderColor: theme.border }]}
        >
          <Text style={[styles.text, { color: theme.peerText }]}>{text}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  title: { fontSize: fontSizes.xs },
  opener: {
    minHeight: 44, justifyContent: 'center', borderWidth: 1, borderRadius: radius.full,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, maxWidth: '92%',
  },
  text: { fontSize: fontSizes.sm, textAlign: 'center' },
});
