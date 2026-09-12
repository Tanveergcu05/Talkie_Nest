import React, { useState } from "react";
import { Menu, Heart, Compass, Sparkles, Users, Rocket, User, MessageSquare, LogOut, ShieldCheck, X, Coins, Wallet, Landmark } from "lucide-react";
import { AppScreen, UserProfile } from "../types";

interface ExploreScreenProps {
  userProfile: UserProfile;
  onStartSearching: () => void;
  onNavigate: (screen: AppScreen) => void;
}

export default function ExploreScreen({ userProfile, onStartSearching, onNavigate }: ExploreScreenProps) {
  const [activeTab, setActiveTab] = useState<"explore" | "profile" | "chats">("explore");
  const [editName, setEditName] = useState<string>(userProfile.fullName);
  const [showSavedToast, setShowSavedToast] = useState<boolean>(false);
  
  // Sidebar states
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [coins, setCoins] = useState<number>(420);
  const [showCoinLoadModal, setShowCoinLoadModal] = useState<boolean>(false);
  const [showLogoutModal, setShowLogoutModal] = useState<boolean>(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    userProfile.fullName = editName;
    setShowSavedToast(true);
    setTimeout(() => setShowSavedToast(false), 2000);
  };

  // Helper to get gender suffix for user Display
  const getUserGenderSuffix = (genderStr: string) => {
    const g = genderStr.toLowerCase();
    if (g === "male" || g === "boy") return "-boy";
    if (g === "female" || g === "girl") return "-girl";
    return "-fluid";
  };

  const userDisplayId = `${userProfile.fullName}${getUserGenderSuffix(userProfile.gender)}`;

  return (
    <div className="flex-1 flex flex-col justify-between bg-[#fcf9f9] select-none h-full relative overflow-hidden">
      
      {/* 1. Header Bar */}
      <header className="h-14 bg-white border-b border-gray-100 px-4 flex items-center justify-between shadow-sm shrink-0 z-25">
        <button 
          onClick={() => setIsSidebarOpen(true)}
          className="p-1.5 text-gray-600 hover:text-[#e11d48] hover:bg-rose-50 rounded-full cursor-pointer transition-colors"
          title="Open Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Logo block */}
        <div className="flex items-center gap-1.5">
          <div className="w-7 h-7 bg-[#e11d48] rounded-full flex items-center justify-center text-white">
            <Heart className="w-4 h-4 fill-white animate-pulse" />
          </div>
          <span className="text-lg font-bold tracking-tight text-gray-900 font-display">
            TalkieNest
          </span>
        </div>

        {/* Level Balance Pill */}
        <button 
          onClick={() => setShowCoinLoadModal(true)}
          className="flex items-center gap-1.5 bg-[#ffeceb] hover:bg-[#ffd5d2]/50 px-3.5 py-1.5 rounded-full border border-[#ffd5d2] cursor-pointer transition-all"
        >
          <span className="w-1.5 h-1.5 bg-rose-500 rounded-full animate-ping"></span>
          <span className="text-xs font-bold text-[#e11d48] font-mono">{coins}</span>
        </button>
      </header>

      {/* 2. Scrollable Body Content */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5 no-scrollbar pb-24">
        
        {activeTab === "explore" && (
          <div className="space-y-5 animate-fade-in">
            {/* Find Your Match Titles */}
            <div>
              <h3 className="text-xl font-bold text-gray-900 font-display">
                Find Your Match
              </h3>
              <p className="text-xs text-gray-500 font-mono mt-0.5">
                1,350 people are ready to talk!
              </p>
            </div>

            {/* Central "Enter the Nest" Card */}
            <div className="bg-white rounded-[32px] p-6 text-center border border-orange-50/50 shadow-[0_12px_36px_rgba(244,63,94,0.04)] relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-orange-100/40 to-transparent rounded-bl-full pointer-events-none"></div>
              
              {/* Central Compass Icon with Pulse Green Dot */}
              <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
                {/* Echo Pings */}
                <div className="absolute inset-0 bg-[#e11d48]/10 rounded-full animate-ping-slow"></div>
                
                {/* Main Circle */}
                <div className="w-20 h-20 bg-gradient-to-tr from-[#e11d48] to-[#be123c] rounded-full flex items-center justify-center text-white shadow-lg shadow-rose-500/20 relative">
                  <Compass className="w-10 h-10 animate-spin-slow" />
                  
                  {/* Status indicator pulse green dot */}
                  <div className="absolute bottom-1 right-1 w-4.5 h-4.5 bg-emerald-400 rounded-full border-3 border-white flex items-center justify-center">
                    <span className="w-1.5 h-1.5 bg-emerald-600 rounded-full animate-pulse"></span>
                  </div>
                </div>
              </div>

              {/* Enter the Nest Title */}
              <h4 className="text-xl font-bold text-gray-900 mt-4 font-display">
                Enter the Nest
              </h4>
              
              <p className="text-xs text-gray-500 mt-2 max-w-xs mx-auto leading-relaxed">
                Instant audio connection with someone who shares your interests.
              </p>

              {/* Horizontal Gray Tag Pills representing selected interests */}
              <div className="flex flex-wrap justify-center gap-1.5 mt-4">
                {userProfile.interests.map((interest) => (
                  <span
                    key={interest}
                    className="px-3.5 py-1.5 bg-gray-50 text-gray-500 rounded-full text-[10px] font-bold tracking-wider uppercase font-mono border border-gray-100"
                  >
                    {interest}
                  </span>
                ))}
              </div>
            </div>

            {/* Bento-style stats layout */}
            <div className="grid grid-cols-2 gap-3.5">
              {/* Bento Card 1: Best Time */}
              <div className="bg-white rounded-[24px] p-4.5 border border-orange-50/20 shadow-sm flex flex-col justify-between h-28">
                <div className="w-9 h-9 bg-orange-50 rounded-xl flex items-center justify-center text-orange-500">
                  <Sparkles className="w-5 h-5 fill-orange-400 text-orange-500" />
                </div>
                <div>
                  <p className="text-[10px] text-gray-400 font-bold uppercase font-mono">Best Time</p>
                  <p className="text-sm font-bold text-gray-800 mt-0.5">Right Now</p>
                </div>
              </div>

              {/* Bento Card 2: Interests active */}
              <div className="bg-white rounded-[24px] p-4.5 border border-orange-50/20 shadow-sm flex flex-col justify-between h-28">
                <div className="w-9 h-9 bg-rose-50 rounded-xl flex items-center justify-center text-[#e11d48]">
                  <Users className="w-5 h-5 text-[#e11d48]" />
                </div>
                <div>
                  <p className="text-[10px] text-gray-400 font-bold uppercase font-mono">Interests</p>
                  <p className="text-sm font-bold text-gray-800 mt-0.5">12 Active</p>
                </div>
              </div>
            </div>

            {/* Large Rocket action button */}
            <button
              onClick={onStartSearching}
              className="w-full h-14 rounded-2xl bg-gradient-to-r from-[#e11d48] to-[#be123c] text-white font-bold tracking-wide flex items-center justify-center gap-2.5 shadow-lg shadow-rose-500/15 hover:shadow-rose-500/25 active:scale-[0.98] transition-all cursor-pointer text-sm animate-pulse"
            >
              <Rocket className="w-5 h-5 animate-bounce" />
              <span>START SEARCHING</span>
            </button>
          </div>
        )}

        {/* PROFILE TAB VIEW */}
        {activeTab === "profile" && (
          <div className="space-y-5 animate-fade-in">
            <div>
              <h3 className="text-xl font-bold text-gray-900 font-display">
                Your Nest Identity
              </h3>
              <p className="text-xs text-gray-500 font-mono mt-0.5">
                Manage your temporary search coordinates
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="bg-white rounded-3xl p-5 border border-orange-50/50 shadow-sm space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-[#e11d48] font-mono">FULL USERNAME</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-11 px-4 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs text-gray-600 bg-gray-50 p-3.5 rounded-2xl font-mono">
                <div>
                  <span className="text-gray-400 block text-[9px]">GENDER IDENTITY</span>
                  <span className="font-bold text-gray-700">{userDisplayId}</span>
                </div>
                <div>
                  <span className="text-gray-400 block text-[9px]">AGE</span>
                  <span className="font-bold text-gray-700">{userProfile.age} Y/O</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-gray-400 font-mono block">YOUR RELEVANT TAGS</span>
                <div className="flex flex-wrap gap-1.5">
                  {userProfile.interests.map((interest) => (
                    <span
                      key={interest}
                      className="px-3 py-1 bg-rose-50 border border-rose-100 text-[#e11d48] rounded-full text-xs font-semibold"
                    >
                      {interest}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-11 bg-[#e11d48] text-white font-bold rounded-xl text-xs hover:bg-[#be123c] transition-colors"
              >
                Save Identity Details
              </button>
            </form>

            {showSavedToast && (
              <p className="text-xs font-semibold text-center text-emerald-600 bg-emerald-50 py-2 rounded-full border border-emerald-100">
                ✓ Identity coordinates locked successfully!
              </p>
            )}
          </div>
        )}

        {/* CHATS TAB VIEW */}
        {activeTab === "chats" && (
          <div className="space-y-4 animate-fade-in">
            <div>
              <h3 className="text-xl font-bold text-gray-900 font-display">
                Active Connections
              </h3>
              <p className="text-xs text-gray-500 font-mono mt-0.5">
                Secure ephemeral matches (Auto-clear on exit)
              </p>
            </div>

            <div className="bg-white rounded-3xl p-6 text-center border border-gray-100 shadow-sm space-y-3">
              <div className="w-12 h-12 bg-[#ffeceb] text-[#e11d48] rounded-full flex items-center justify-center mx-auto">
                <MessageSquare className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-gray-800">No active static threads</p>
              <p className="text-xs text-gray-500 max-w-xs mx-auto">
                Due to the Ephemeral Protocol, connections disappear immediately after 90 seconds or when skip is triggered. Click on explore and "START SEARCHING" to match.
              </p>
              <button
                onClick={() => setActiveTab("explore")}
                className="px-4 py-2 bg-gradient-to-r from-rose-500 to-orange-400 text-white rounded-full text-xs font-bold"
              >
                Go to Radar Explore
              </button>
            </div>
          </div>
        )}

      </div>

      {/* 3. Bottom Floating Tab Navigation bar */}
      <nav className="absolute bottom-0 inset-x-0 h-[68px] bg-white/95 backdrop-blur-md border-t border-gray-100 px-8 flex items-center justify-between z-20 shadow-lg">
        {/* Tab 1: Profile */}
        <button
          onClick={() => setActiveTab("profile")}
          className={`flex flex-col items-center gap-1 cursor-pointer transition-all ${
            activeTab === "profile" ? "text-[#e11d48]" : "text-gray-400 hover:text-gray-600"
          }`}
        >
          <User className="w-5.5 h-5.5" />
          <span className="text-[10px] font-bold font-mono tracking-wider">Profile</span>
        </button>

        {/* Tab 2: Centered Explore Navigation overlapping circle */}
        <div className="relative -top-3">
          <button
            onClick={() => setActiveTab("explore")}
            className={`w-14 h-14 rounded-full flex items-center justify-center shadow-md transition-all cursor-pointer ${
              activeTab === "explore"
                ? "bg-gradient-to-tr from-[#e11d48] to-[#be123c] text-white ring-4 ring-white shadow-rose-500/20"
                : "bg-white text-gray-400 border border-gray-150 hover:text-gray-600"
            }`}
          >
            <Compass className={`w-7 h-7 ${activeTab === "explore" ? "animate-spin-slow" : ""}`} />
          </button>
        </div>

        {/* Tab 3: Chats */}
        <button
          onClick={() => setActiveTab("chats")}
          className={`flex flex-col items-center gap-1 cursor-pointer transition-all ${
            activeTab === "chats" ? "text-[#e11d48]" : "text-gray-400 hover:text-gray-600"
          }`}
        >
          <div className="relative">
            <MessageSquare className="w-5.5 h-5.5" />
            <span className="absolute top-0 right-0 w-2 h-2 bg-rose-500 rounded-full animate-ping"></span>
          </div>
          <span className="text-[10px] font-bold font-mono tracking-wider">Chats</span>
        </button>
      </nav>

      {/* SLIDE-OUT DRAWER SIDEBAR (As requested) */}
      {isSidebarOpen && (
        <div className="absolute inset-0 z-50 flex">
          {/* Backdrop */}
          <div 
            onClick={() => setIsSidebarOpen(false)}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
          ></div>

          {/* Sidebar Drawer container - slides in from left */}
          <div className="relative w-72 max-w-[80vw] bg-white h-full shadow-2xl flex flex-col justify-between p-6 animate-fade-in z-50 border-r border-gray-100">
            
            {/* Upper Content */}
            <div className="space-y-6">
              {/* Header inside drawer */}
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-gradient-to-tr from-[#e11d48] to-[#be123c] rounded-full flex items-center justify-center text-white">
                    <Heart className="w-4.5 h-4.5 fill-white" />
                  </div>
                  <span className="font-bold text-gray-900 text-sm">TalkieNest Suite</span>
                </div>
                <button 
                  onClick={() => setIsSidebarOpen(false)}
                  className="p-1 text-gray-400 hover:text-gray-900 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* User Identity Info Card */}
              <div className="bg-rose-50/40 border border-rose-100/60 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-full bg-[#ffeceb] flex items-center justify-center text-[#e11d48]">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-gray-400 font-mono tracking-wider">SECURE ID</h5>
                    <p className="text-sm font-bold text-gray-800 font-display break-all">{userDisplayId}</p>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-2 text-[10px] text-gray-400 font-mono border-t border-rose-100/50">
                  <span>Gender: {userProfile.gender}</span>
                  <span>Age: {userProfile.age} Y/O</span>
                </div>
              </div>

              {/* Coin Wallet Section (As requested) */}
              <div className="bg-gradient-to-br from-amber-50 to-orange-50/50 border border-amber-100/70 rounded-2xl p-4.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-600">
                    <Wallet className="w-4 h-4" />
                    <span className="text-xs font-bold tracking-wider uppercase font-mono">Coin Wallet</span>
                  </div>
                  <span className="text-xs font-black text-[#e11d48] font-mono">{coins} Coins</span>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] text-gray-500 font-sans leading-relaxed">
                    Coins are used to unlock premium stream actions like sending disappearing photo streams (Camera access) & premium matches!
                  </p>
                </div>

                <button
                  onClick={() => {
                    setShowCoinLoadModal(true);
                    setIsSidebarOpen(false);
                  }}
                  className="w-full h-9 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm shadow-amber-500/10 cursor-pointer transition-all"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>Sikka Khareedain</span>
                </button>
              </div>

              {/* Ephemeral Protocols Safety Tips list */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-gray-400 font-mono tracking-wider uppercase block">NEST RULES</span>
                
                <div className="space-y-2.5 text-xs text-gray-600">
                  <div className="flex gap-2 items-start">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <p className="leading-tight"><strong>No digital paper trail</strong>: Everything vanishes recursively in 90 seconds.</p>
                  </div>
                  <div className="flex gap-2 items-start">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <p className="leading-tight"><strong>Mobile Protection</strong>: Raw mobile numbers are automatically blocked from transmission.</p>
                  </div>
                </div>
              </div>

            </div>

            {/* Logout controls */}
            <div className="border-t border-gray-100 pt-4">
              <button
                onClick={() => {
                  setShowLogoutModal(true);
                  setIsSidebarOpen(false);
                }}
                className="w-full h-11 rounded-xl bg-gray-50 hover:bg-red-50 text-gray-600 hover:text-red-500 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border border-gray-200"
              >
                <LogOut className="w-4 h-4" />
                <span>End Identity Session (Logout)</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* COIN LOADING DIALOG MODAL (As requested) */}
      {showCoinLoadModal && (
        <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 z-55 animate-fade-in">
          <div className="bg-white rounded-[32px] p-6 max-w-sm w-full text-center space-y-5 shadow-2xl relative">
            <button 
              onClick={() => setShowCoinLoadModal(false)}
              className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-gray-900 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>

            {/* Golden Wallet badge */}
            <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-500 mx-auto shadow-md">
              <Landmark className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-bold text-gray-900 font-display">TalkieNest Wallet Coins</h3>
              <p className="text-xs text-gray-500">Select premium Sikka packages to recharge your balance instantly!</p>
            </div>

            {/* Current Balance */}
            <div className="bg-gray-50 rounded-2xl p-3.5 flex items-center justify-between border border-gray-100 font-mono text-xs">
              <span className="text-gray-400 font-bold uppercase">WALLET BALANCE</span>
              <span className="text-sm font-bold text-[#e11d48]">{coins} Coins</span>
            </div>

            {/* Packages */}
            <div className="space-y-2">
              <button
                onClick={() => {
                  setCoins(prev => prev + 100);
                  alert("✓ Loaded 100 Coins successfully!");
                  setShowCoinLoadModal(false);
                }}
                className="w-full p-3 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-100 hover:border-amber-300 rounded-xl text-left flex justify-between items-center transition-all cursor-pointer"
              >
                <div>
                  <span className="block text-xs font-bold text-amber-950 font-sans">Starter Coin Pack</span>
                  <span className="block text-[10px] text-amber-600 font-mono">+100 Coins</span>
                </div>
                <span className="text-xs font-bold bg-amber-500 text-white px-2.5 py-1 rounded-full font-mono">Rs 150</span>
              </button>

              <button
                onClick={() => {
                  setCoins(prev => prev + 500);
                  alert("✓ Loaded 500 Coins successfully!");
                  setShowCoinLoadModal(false);
                }}
                className="w-full p-3 bg-gradient-to-r from-yellow-50 to-amber-50 border border-yellow-100 hover:border-yellow-300 rounded-xl text-left flex justify-between items-center transition-all cursor-pointer"
              >
                <div>
                  <span className="block text-xs font-bold text-amber-950 font-sans">Pro Streamer Pack</span>
                  <span className="block text-[10px] text-amber-600 font-mono">+500 Coins + Disappearing Streams</span>
                </div>
                <span className="text-xs font-bold bg-yellow-500 text-slate-950 px-2.5 py-1 rounded-full font-mono">Rs 500</span>
              </button>
            </div>

            <button
              onClick={() => setShowCoinLoadModal(false)}
              className="w-full py-2.5 text-xs font-bold text-gray-400 hover:text-gray-700"
            >
              Cancel Payment Gateway
            </button>
          </div>
        </div>
      )}

      {/* CUSTOM PROFESSIONAL LOGOUT CONFIRMATION DIALOG (As requested) */}
      {showLogoutModal && (
        <div className="absolute inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-6 z-55 animate-fade-in">
          <div className="bg-[#111723] border border-rose-500/20 rounded-[32px] p-6 max-w-sm w-full text-center space-y-5 shadow-2xl relative">
            <button 
              onClick={() => setShowLogoutModal(false)}
              className="absolute top-4 right-4 p-1.5 text-gray-400 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>

            {/* Glowing red logo badge */}
            <div className="w-16 h-16 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex items-center justify-center text-[#e11d48] mx-auto shadow-lg shadow-rose-500/5 animate-pulse">
              <LogOut className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-white tracking-tight font-display">End Identity Session?</h3>
              <p className="text-xs text-gray-400 px-2 leading-relaxed">
                Wiping active security logs. Your temporary username & unmatched feed parameters will be deleted permanently.
              </p>
            </div>

            {/* Quick alert bar */}
            <div className="bg-rose-950/40 border border-rose-500/20 rounded-2xl p-3 text-[11px] text-rose-300 font-sans text-left leading-relaxed">
              ⚠️ <strong>Security Rule</strong>: Is option se aap security protocol se safely disconnect ho kar direct <strong>Login screen</strong> par chaley jayenge.
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <button
                onClick={() => {
                  setShowLogoutModal(false);
                  onNavigate(AppScreen.LOGIN);
                }}
                className="w-full h-11 bg-gradient-to-r from-[#e11d48] to-[#be123c] text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 hover:opacity-95 transition-all cursor-pointer shadow-lg shadow-rose-500/10"
              >
                <span>Haan, Safely Log Out (Login Screen)</span>
              </button>

              <button
                onClick={() => setShowLogoutModal(false)}
                className="w-full h-11 bg-[#1a2233] hover:bg-[#232f47] text-gray-300 border border-gray-800 font-bold text-xs rounded-xl transition-all cursor-pointer"
              >
                Nahi, Cancel Karein
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
