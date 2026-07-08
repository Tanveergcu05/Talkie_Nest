import React, { useState } from "react";
import { AppScreen, UserProfile, MatchedFriend } from "./types";
import PhoneContainer from "./components/PhoneContainer";
import WelcomeScreen from "./components/WelcomeScreen";
import LoginScreen from "./components/LoginScreen";
import SignupScreen from "./components/SignupScreen";
import ExploreScreen from "./components/ExploreScreen";
import SearchingScreen from "./components/SearchingScreen";
import ChatScreen from "./components/ChatScreen";

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(AppScreen.WELCOME);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [matchedFriend, setMatchedFriend] = useState<MatchedFriend | null>(null);

  // Initial dummy state for resetting or fallback
  const handleReset = () => {
    setCurrentScreen(AppScreen.WELCOME);
    setUserProfile(null);
    setMatchedFriend(null);
  };

  // Safe navigation that resets session states on logout/back to auth
  const handleNavigate = (screen: AppScreen) => {
    if (screen === AppScreen.WELCOME || screen === AppScreen.LOGIN || screen === AppScreen.SIGNUP) {
      setUserProfile(null);
      setMatchedFriend(null);
    }
    setCurrentScreen(screen);
  };

  // Predefined cool peer names & interest lists to match dynamically
  const matchPoolNames = ["TN-48291X", "TN-30294M", "TN-58291Z", "TN-12493K", "TN-88591V"];
  const gendersPool = ["Male", "Female", "Non-binary"];

  const generateRandomMatch = (userInterests: string[]) => {
    const randomName = matchPoolNames[Math.floor(Math.random() * matchPoolNames.length)];
    const randomAge = Math.floor(Math.random() * 8) + 20; // 20 - 27
    const randomGender = gendersPool[Math.floor(Math.random() * gendersPool.length)];
    
    // Shared interests will include at least one user-selected interest and maybe 1-2 others
    const fallbackPool = ["Music", "Travel", "Gaming", "Art", "Coffee", "Fitness"];
    const shared = [...userInterests];
    
    // Add 1 more if they don't have enough
    if (shared.length < 3) {
      const unused = fallbackPool.filter(i => !shared.includes(i));
      if (unused.length > 0) {
        shared.push(unused[Math.floor(Math.random() * unused.length)]);
      }
    }

    return {
      id: `peer-${Date.now()}`,
      name: randomName,
      age: randomAge,
      gender: randomGender,
      interests: shared
    };
  };

  const handleSignupComplete = (profile: UserProfile) => {
    setUserProfile(profile);
    setCurrentScreen(AppScreen.EXPLORE);
  };

  const handleLoginComplete = (name: string) => {
    setUserProfile({
      fullName: name,
      age: 24,
      gender: "Male",
      interests: ["Travel", "Coffee", "Music"]
    });
    setCurrentScreen(AppScreen.EXPLORE);
  };

  const handleStartSearching = () => {
    setCurrentScreen(AppScreen.SEARCHING);
  };

  const handleMatchFound = () => {
    const interests = userProfile ? userProfile.interests : ["Travel", "Coffee"];
    const peer = generateRandomMatch(interests);
    setMatchedFriend(peer);
    setCurrentScreen(AppScreen.CHAT);
  };

  const handleSkipMatch = () => {
    // Quickly go to searching state for a visual "skipping" radar block, then match a new one!
    setCurrentScreen(AppScreen.SEARCHING);
  };

  return (
    <PhoneContainer onReset={handleReset}>
      {currentScreen === AppScreen.WELCOME && (
        <WelcomeScreen onNavigate={handleNavigate} />
      )}
      
      {currentScreen === AppScreen.LOGIN && (
        <LoginScreen 
          onLogin={handleLoginComplete} 
          onNavigate={handleNavigate} 
        />
      )}
      
      {currentScreen === AppScreen.SIGNUP && (
        <SignupScreen 
          onSignup={handleSignupComplete} 
          onNavigate={handleNavigate} 
        />
      )}
      
      {currentScreen === AppScreen.EXPLORE && userProfile && (
        <ExploreScreen 
          userProfile={userProfile} 
          onStartSearching={handleStartSearching} 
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
          onSkip={handleSkipMatch} 
        />
      )}
    </PhoneContainer>
  );
}
