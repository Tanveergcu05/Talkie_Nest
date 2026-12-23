import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Text } from './ui/AppText';
import { LinearGradient } from 'expo-linear-gradient';
import { BUTTON_GRADIENT } from '../theme/buttons';
import { fontSizes } from '../theme';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Prevents silent white-screen deaths from uncaught render errors. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <View style={styles.wrap}>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.msg}>
          Please try again.
        </Text>
        <TouchableOpacity
          style={styles.btnWrap}
          onPress={() => this.setState({ error: null })}
          activeOpacity={0.9}
        >
          <LinearGradient
            colors={[...BUTTON_GRADIENT]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.btn}
          >
            <Text style={styles.btnText}>Try again</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: '#0b0f17',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  title: { fontSize: fontSizes.lg, fontWeight: '800', color: '#f5f1e8' },
  msg: { fontSize: fontSizes.sm, color: '#a9b2c0', textAlign: 'center' },
  btnWrap: { marginTop: 8, alignSelf: 'stretch', maxWidth: 280 },
  btn: {
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  btnText: { color: '#22060b', fontWeight: '700', fontSize: fontSizes.sm },
});
