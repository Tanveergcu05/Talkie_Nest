import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { a11yErrorProps } from '../../utils/a11y';

export default function FieldError({ message }: { message?: string }) {
  const { colors } = useAppTheme();
  if (!message) return null;
  return <Text style={[styles.text, { color: colors.red500 }]} {...a11yErrorProps()}>{message}</Text>;
}

const styles = StyleSheet.create({
  text: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 6,
    marginLeft: 4,
    lineHeight: 16,
  },
});
