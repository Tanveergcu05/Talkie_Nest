import React from "react";
// @ts-ignore
import logoImg from "../assets/images/talkienest_logo_1782804367429.jpg";
import { UserPlus, LogIn, ShieldAlert } from "lucide-react";
import { AppScreen } from "../types";

interface WelcomeScreenProps {
  onNavigate: (screen: AppScreen) => void;
}

export default function WelcomeScreen({ onNavigate }: WelcomeScreenProps) {
  const hashtags = ["#Tech", "#Dating", "#Privacy", "#Art", "#Future"];

  return (
    <div className="flex-1 flex flex-col justify-between bg-gradient-to-b from-[#fffaf9] via-[#fff5f4] to-[#ffeceb] px-6 py-8 relative select-none text-center">
      
      {/* Top spacer / subtle branding */}
      <div className="h-4"></div>

      {/* Main Branding Section */}
      <div className="flex flex-col items-center gap-6">
        {/* Neon Logo Card */}
        <div className="relative group">
          <div className="absolute inset-0 bg-cyan-400 rounded-3xl blur-md opacity-25 group-hover:opacity-40 transition-opacity"></div>
          <div className="relative w-28 h-28 bg-[#0a0f18] rounded-3xl p-0.5 overflow-hidden shadow-xl border border-cyan-500/20">
            <img 
              src={logoImg} 
              alt="TalkieNest Nest" 
              className="w-full h-full object-cover rounded-[22px] select-none"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>

        {/* Title and Tagline */}
        <div className="space-y-3">
          <h2 className="text-3xl font-bold tracking-tight text-gray-900 font-display">
            Welcome to <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ff6040] to-[#ff4060]">TalkieNest</span>
          </h2>
          <p className="text-sm text-gray-500 max-w-xs mx-auto leading-relaxed">
            Connect with like-minded people through secure, ephemeral conversations.
          </p>
        </div>

        {/* Dynamic Hashtag Pills */}
        <div className="flex flex-wrap justify-center gap-2 max-w-xs mx-auto pt-2">
          {hashtags.map((tag) => (
            <span
              key={tag}
              className="px-3 py-1 bg-[#ffeceb] text-[#ff5252] rounded-full text-xs font-medium border border-[#ffd5d2] transition-transform hover:scale-105"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Interactive Action Buttons */}
      <div className="space-y-4 pt-4">
        {/* Sign Up Button */}
        <button
          onClick={() => onNavigate(AppScreen.SIGNUP)}
          className="w-full h-13 rounded-full bg-gradient-to-r from-[#ff7a50] to-[#ff4c62] text-white font-medium flex items-center justify-center gap-2.5 shadow-lg shadow-rose-500/15 hover:shadow-rose-500/25 active:scale-[0.98] transition-all cursor-pointer"
        >
          <span>Sign Up</span>
          <UserPlus className="w-4 h-4" />
        </button>

        {/* Login Button */}
        <button
          onClick={() => onNavigate(AppScreen.LOGIN)}
          className="w-full h-13 rounded-full bg-white text-[#ff5252] font-semibold border border-[#ffd5d2] flex items-center justify-center gap-2.5 hover:bg-rose-50/50 active:scale-[0.98] transition-all cursor-pointer shadow-sm"
        >
          <span>Login</span>
          <LogIn className="w-4 h-4" />
        </button>

        {/* Ephemeral protocol acknowledgement text */}
        <p className="text-[10px] text-gray-400 mt-2">
          By proceeding, you acknowledge the{" "}
          <span className="underline cursor-pointer hover:text-rose-500">
            Ephemeral Protocol
          </span>.
        </p>
      </div>

      {/* Footer connection status bar */}
      <div className="flex items-center justify-center gap-2 mt-4 text-[10px] font-mono font-bold text-gray-400 tracking-wider">
        <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
        <span>SECURE CONNECTION ACTIVE</span>
      </div>
      
    </div>
  );
}
