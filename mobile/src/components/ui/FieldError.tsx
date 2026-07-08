import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { colors } from '../../theme';

export default function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <Text style={styles.text}>{message}</Text>;
}

const styles = StyleSheet.create({
  text: {
    fontSize: 11,
    color: colors.red500,
    fontWeight: '600',
    marginTop: 6,
    marginLeft: 4,
    lineHeight: 16,
  },
});
