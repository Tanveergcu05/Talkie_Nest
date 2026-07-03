import React, { useState, useCallback } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppScreen, UserProfile, MatchedFriend } from './types';
import { WelcomeScreen, LoginScreen, SignupScreen } from './components/AuthScreens';
import ExploreScreen from './components/ExploreScreen';
import SearchingScreen from './components/SearchingScreen';
import ChatScreen from './components/ChatScreen';
import { generateRandomMatch } from './utils/matchUtils';
import { colors } from './theme';

export default function TalkieNestApp() {
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(AppScreen.WELCOME);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [matchedFriend, setMatchedFriend] = useState<MatchedFriend | null>(null);

  const handleNavigate = useCallback((screen: AppScreen) => {
    if ([AppScreen.WELCOME, AppScreen.LOGIN, AppScreen.SIGNUP].includes(screen)) {
      setUserProfile(null);
      setMatchedFriend(null);
    }
    setCurrentScreen(screen);
  }, []);

  const handleLogin = useCallback((name: string) => {
    setUserProfile({ fullName: name, age: 24, gender: 'Male', interests: ['Travel', 'Coffee', 'Music'] });
    setCurrentScreen(AppScreen.EXPLORE);
  }, []);

  const handleSignup = useCallback((profile: UserProfile) => {
    setUserProfile(profile);
    setCurrentScreen(AppScreen.EXPLORE);
  }, []);

  const handleMatchFound = useCallback(() => {
    setMatchedFriend(generateRandomMatch(userProfile?.interests || ['Travel', 'Coffee']));
    setCurrentScreen(AppScreen.CHAT);
  }, [userProfile]);

  const isDarkScreen = currentScreen === AppScreen.CHAT;

  return (
    <SafeAreaProvider>
      <StatusBar style={isDarkScreen ? 'light' : 'dark'} />
      <SafeAreaView style={{ flex: 1, backgroundColor: isDarkScreen ? colors.chatBg : colors.white }}>
        {currentScreen === AppScreen.WELCOME && (
          <WelcomeScreen onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.LOGIN && (
          <LoginScreen onLogin={handleLogin} onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.SIGNUP && (
          <SignupScreen onSignup={handleSignup} onNavigate={handleNavigate} />
        )}
        {currentScreen === AppScreen.EXPLORE && userProfile && (
          <ExploreScreen
            userProfile={userProfile}
            onStartSearching={() => setCurrentScreen(AppScreen.SEARCHING)}
            onNavigate={handleNavigate}
          />
        )}
        {currentScreen === AppScreen.SEARCHING && (
          <SearchingScreen
            onCancel={() => setCurrentScreen(AppScreen.EXPLORE)}
            onMatched={handleMatchFound}
          />
        )}
        {currentScreen === AppScreen.CHAT && userProfile && matchedFriend && (
          <ChatScreen
            userProfile={userProfile}
            matchedFriend={matchedFriend}
            onExit={() => setCurrentScreen(AppScreen.EXPLORE)}
            onSkip={() => setCurrentScreen(AppScreen.SEARCHING)}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
