import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { ChatTheme } from '../../theme/chatThemes';

const READ_BLUE = { light: '#0277bd', dark: '#4fc3f7' };
const LABELS = { sent: 'Sent', delivered: 'Delivered', seen: 'Read' };

/** One grey tick: sent. Two grey ticks: on the other phone. Two blue ticks: read. */
export default function MessageTicks({ status, theme }: { status: 'sent' | 'delivered' | 'seen'; theme: ChatTheme }) {
  const color = status === 'seen' ? READ_BLUE[theme.mode] : theme.mutedText;
  const line = {
    stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none',
  };
  const two = status !== 'sent';
  // Both ticks are drawn whole, with free space around them, so that no phone cuts an edge.
  return (
    <View accessible accessibilityLabel={LABELS[status]}>
      <Svg width={two ? 25 : 17} height={14} viewBox={two ? '0 0 25 14' : '0 0 17 14'}>
        <Path d="M2.5 7.5 L6.3 11.3 L14 2.8" {...line} />
        {two && <Path d="M10.5 7.5 L14.3 11.3 L22 2.8" {...line} />}
      </Svg>
    </View>
  );
}
