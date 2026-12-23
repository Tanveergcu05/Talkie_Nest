import React from 'react';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import TalkieNestApp from './src/App';
import ErrorBoundary from './src/components/ErrorBoundary';
import { lightColors } from './src/theme';
import { FONT_FILES, setFontsReady } from './src/theme/fonts';

export default function App() {
  const [loaded, failed] = useFonts(FONT_FILES);
  // Same colour as the splash screen. A font that cannot load never keeps the app closed.
  if (!loaded && !failed) return <View style={{ flex: 1, backgroundColor: lightColors.welcomeBgTop }} />;
  setFontsReady(loaded);
  return (
    <ErrorBoundary>
      <TalkieNestApp />
    </ErrorBoundary>
  );
}
