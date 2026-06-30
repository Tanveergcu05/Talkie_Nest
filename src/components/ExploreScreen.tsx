import React, { useState } from "react";
import { Menu, Heart, Compass, Sparkles, Users, Rocket, User, MessageSquare } from "lucide-react";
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

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    userProfile.fullName = editName;
    setShowSavedToast(true);
    setTimeout(() => setShowSavedToast(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col justify-between bg-[#fcf9f9] select-none h-full relative">
      
      {/* 1. Header Bar */}
      <header className="h-14 bg-white border-b border-gray-100 px-4 flex items-center justify-between shadow-sm shrink-0">
        <button 
          onClick={() => alert("TalkieNest Menu - Ephemeral Protocol Secured")}
          className="p-1 text-gray-600 hover:text-gray-900 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Logo block */}
        <div className="flex items-center gap-1.5">
          <div className="w-7 h-7 bg-[#ff4c62] rounded-full flex items-center justify-center text-white">
            <Heart className="w-4 h-4 fill-white" />
          </div>
          <span className="text-lg font-bold tracking-tight text-gray-900 font-display">
            TalkieNest
          </span>
        </div>

        {/* Level Balance Pill */}
        <div className="flex items-center gap-1 bg-[#ffeceb] px-3 py-1 rounded-full border border-[#ffd5d2]">
          <span className="w-1.5 h-1.5 bg-rose-500 rounded-full animate-ping"></span>
          <span className="text-xs font-bold text-[#ff4c62] font-mono">420</span>
        </div>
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
                <div className="absolute inset-0 bg-[#ff4c62]/10 rounded-full animate-ping-slow"></div>
                
                {/* Main Circle */}
                <div className="w-20 h-20 bg-gradient-to-tr from-[#ff6050] to-[#ff4c62] rounded-full flex items-center justify-center text-white shadow-lg shadow-rose-500/20 relative">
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
                <div className="w-9 h-9 bg-rose-50 rounded-xl flex items-center justify-center text-[#ff4c62]">
                  <Users className="w-5 h-5 text-[#ff4c62]" />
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
              className="w-full h-14 rounded-2xl bg-gradient-to-r from-[#ff704a] to-[#ff4260] text-white font-bold tracking-wide flex items-center justify-center gap-2.5 shadow-lg shadow-rose-500/15 hover:shadow-rose-500/25 active:scale-[0.98] transition-all cursor-pointer text-sm"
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
                <label className="text-[10px] font-bold text-[#ff4c62] font-mono">FULL USERNAME</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-11 px-4 border border-gray-200 rounded-xl text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs text-gray-600 bg-gray-50 p-3.5 rounded-2xl font-mono">
                <div>
                  <span className="text-gray-400 block text-[9px]">GENDER</span>
                  <span className="font-bold text-gray-700">{userProfile.gender}</span>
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
                      className="px-3 py-1 bg-rose-50 border border-rose-100 text-[#ff4c62] rounded-full text-xs font-semibold"
                    >
                      {interest}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-11 bg-[#ff4c62] text-white font-bold rounded-xl text-xs hover:bg-[#e63e54] transition-colors"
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
              <div className="w-12 h-12 bg-[#ffeceb] text-[#ff4c62] rounded-full flex items-center justify-center mx-auto">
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
      <nav className="absolute bottom-0 inset-x-0 h-[68px] bg-white/95 backdrop-blur-md border-t border-gray-100 px-8 flex items-center justify-between z-30 shadow-lg">
        {/* Tab 1: Profile */}
        <button
          onClick={() => setActiveTab("profile")}
          className={`flex flex-col items-center gap-1 cursor-pointer transition-all ${
            activeTab === "profile" ? "text-[#ff4c62]" : "text-gray-400 hover:text-gray-600"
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
                ? "bg-gradient-to-tr from-[#ff6050] to-[#ff4c62] text-white ring-4 ring-white shadow-rose-500/20"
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
            activeTab === "chats" ? "text-[#ff4c62]" : "text-gray-400 hover:text-gray-600"
          }`}
        >
          <div className="relative">
            <MessageSquare className="w-5.5 h-5.5" />
            <span className="absolute top-0 right-0 w-2 h-2 bg-rose-500 rounded-full animate-ping"></span>
          </div>
          <span className="text-[10px] font-bold font-mono tracking-wider">Chats</span>
        </button>
      </nav>
      
    </div>
  );
}
