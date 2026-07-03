import React from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ChatScreen from './src/screens/ChatScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <View style={styles.appContainer}>
        {/* Dark theme ke mutabiq StatusBar configuring */}
        <StatusBar 
          barStyle="light-content" 
          backgroundColor="#070a0f" 
          translucent={false}
        />
        
        {/* Main Chat Screen Engine */}
        <ChatScreen />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    backgroundColor: '#070a0f', // Global deep space color matching theme spec
  },
});