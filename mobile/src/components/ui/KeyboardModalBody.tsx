import React from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet } from 'react-native';
import { spacing } from '../../theme';

/** Dark background of a dialog with text fields: the card stays above the keyboard, and scrolls when it is taller. */
export default function KeyboardModalBody({ children }: { children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
});
