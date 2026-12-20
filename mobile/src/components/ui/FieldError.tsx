import React from 'react';
import { StyleSheet } from 'react-native';
import { Text } from './AppText';
import { useAppTheme } from '../../context/ThemeContext';
import { fontSizes } from '../../theme';

export default function FieldError({ message }: { message?: string }) {
  const { colors } = useAppTheme();
  if (!message) return null;
  return <Text style={[styles.text, { color: colors.red500 }]}>{message}</Text>;
}

const styles = StyleSheet.create({
  text: {
    fontSize: fontSizes.xs,
    fontWeight: '600',
    marginTop: 6,
    marginLeft: 4,
    lineHeight: 16,
  },
});
