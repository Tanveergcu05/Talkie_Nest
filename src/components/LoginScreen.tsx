import React, { useState } from "react";
import { User, Lock, Eye, EyeOff, Heart, ArrowRight } from "lucide-react";
import { AppScreen } from "../types";

interface LoginScreenProps {
  onLogin: (name: string) => void;
  onNavigate: (screen: AppScreen) => void;
}

export default function LoginScreen({ onLogin, onNavigate }: LoginScreenProps) {
  const [name, setName] = useState<string>("");
  const [password, setPassword] = useState<string>("password123");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter your name");
      return;
    }
    setError("");
    onLogin(name);
  };

  return (
    <div className="flex-1 flex flex-col justify-between bg-gradient-to-b from-[#fff7f5] via-[#fff0ed] to-[#ffe5e0] px-6 py-6 select-none overflow-y-auto no-scrollbar">
      
      {/* Top Section */}
      <div className="flex flex-col items-center mt-4">
        {/* Heart icon in soft white circle */}
        <div className="w-18 h-18 bg-white rounded-full flex items-center justify-center shadow-[0_8px_20px_-4px_rgba(239,68,68,0.15)] ring-1 ring-rose-50/50">
          <Heart className="w-8 h-8 text-[#ff4c62] fill-[#ff4c62] animate-pulse" />
        </div>
        
        <h2 className="text-3xl font-bold text-gray-900 mt-4 tracking-tight font-display">
          TalkieNest
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Find your perfect connection
        </p>
      </div>

      {/* Login Card Container */}
      <div className="my-auto py-4">
        <form 
          onSubmit={handleSubmit}
          className="bg-white rounded-[32px] p-6 shadow-[0_12px_40px_rgba(244,63,94,0.06)] border border-[#fff2f0] space-y-5"
        >
          {/* Full Name Field */}
          <div className="space-y-2">
            <label htmlFor="login-name" className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-gray-400 font-mono">
              <User className="w-3.5 h-3.5 text-gray-400" aria-hidden="true" />
              <span>FULL NAME</span>
            </label>
            
            <div className="relative">
              <input
                id="login-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Enter your name"
                aria-invalid={!!error}
                aria-describedby={error ? "login-name-error" : undefined}
                className="w-full h-12 px-5 bg-white border border-gray-200 rounded-full text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#ff4c62] focus:ring-1 focus:ring-[#ff4c62]/20 transition-all font-sans"
              />
            </div>
            {error && <p id="login-name-error" role="alert" className="text-xs text-rose-500 font-medium px-2">{error}</p>}
          </div>

          {/* Password Field */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-gray-400 font-mono">
                <Lock className="w-3.5 h-3.5 text-gray-400" aria-hidden="true" />
                <span>PASSWORD</span>
              </label>
              <button
                type="button"
                className="text-[11px] font-bold text-[#ff4c62] hover:underline"
                onClick={() => alert("Simulation detail: Just write any name to match instantly!")}
              >
                Forgot?
              </button>
            </div>
            
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full h-12 pl-5 pr-12 bg-white border border-gray-200 rounded-full text-sm text-gray-800 focus:outline-none focus:border-[#ff4c62] transition-all font-sans tracking-widest"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-2 min-h-11 min-w-11"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Action button */}
          <button
            type="submit"
            className="w-full h-12.5 rounded-full bg-gradient-to-r from-[#ff5e50] to-[#ff4260] text-white font-semibold flex items-center justify-center gap-2 shadow-md shadow-rose-500/10 hover:shadow-rose-500/20 active:scale-[0.98] transition-all cursor-pointer mt-2"
          >
            <span>Login</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Bottom Footer Section */}
      <div className="text-center pb-2">
        <p className="text-xs text-gray-500">
          Don't have an account?{" "}
          <button
            onClick={() => onNavigate(AppScreen.SIGNUP)}
            className="text-[#ff4c62] font-bold hover:underline cursor-pointer"
          >
            Join Now
          </button>
        </p>
      </div>
      
    </div>
  );
}
