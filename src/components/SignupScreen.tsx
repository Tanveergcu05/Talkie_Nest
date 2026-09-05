import React, { useState } from "react";
import { User, Lock, Eye, EyeOff, Calendar, ChevronDown, Check, ArrowRight } from "lucide-react";
import { AppScreen, UserProfile } from "../types";

interface SignupScreenProps {
  onSignup: (profile: UserProfile) => void;
  onNavigate: (screen: AppScreen) => void;
}

export default function SignupScreen({ onSignup, onNavigate }: SignupScreenProps) {
  const [fullName, setFullName] = useState<string>("");
  const [age, setAge] = useState<number>(24);
  const [gender, setGender] = useState<string>("Select");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [password, setPassword] = useState<string>("••••••••");
  
  // Available interests listed in the mockup screenshot (Image 6)
  const availableInterests = ["Music", "Travel", "Gaming", "Art", "Coffee", "Fitness"];
  const [selectedInterests, setSelectedInterests] = useState<string[]>(["Travel", "Coffee"]);
  const [error, setError] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const toggleInterest = (interest: string) => {
    if (error) setError("");
    if (selectedInterests.includes(interest)) {
      setSelectedInterests(selectedInterests.filter(i => i !== interest));
    } else {
      setSelectedInterests([...selectedInterests, interest]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!fullName.trim()) {
      setError("Please enter your name");
      return;
    }
    if (selectedInterests.length === 0) {
      setError("Please select at least one interest");
      return;
    }
    if (!Number.isFinite(age) || age < 18 || age > 120) {
      setError("Please enter a valid age between 18 and 120");
      return;
    }
    setError("");
    setSubmitting(true);
    
    onSignup({
      fullName,
      age,
      gender: gender === "Select" ? "Non-binary" : gender,
      interests: selectedInterests
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-gradient-to-b from-[#fff7f5] via-[#fff0ed] to-[#ffe5e0] px-6 py-5 select-none overflow-y-auto no-scrollbar justify-between">
      
      {/* Top Branding Section */}
      <div className="flex flex-col items-center mt-2 mb-4">
        {/* Soft squircle orange-pink gradient logo background */}
        <div className="w-16 h-16 bg-gradient-to-br from-[#ff7a50] to-[#ff4c62] rounded-[22px] flex items-center justify-center shadow-lg shadow-rose-500/15">
          <svg className="w-9 h-9 text-white" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
          </svg>
        </div>
        
        <h2 className="text-2xl font-bold text-[#ff4c62] mt-3 tracking-tight font-display">
          TalkieNest
        </h2>
        <p className="text-xs text-gray-400 mt-0.5">
          Start your vibrant connection today
        </p>
      </div>

      {/* Forms Section */}
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        
        {/* Full Name input */}
        <div className="space-y-1.5">
          <label htmlFor="signup-full-name" className="text-[9px] font-bold tracking-wider text-[#ff5a5a] font-mono block">
            FULL NAME
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
              <User className="w-4 h-4" />
            </span>
            <input
              id="signup-full-name"
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (error) setError("");
              }}
              placeholder="Alex Rivers"
              className="w-full h-11 pl-11 pr-4 bg-white border border-gray-150 rounded-full text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#ff4c62] transition-all"
            />
          </div>
        </div>

        {/* Age and Gender row */}
        <div className="grid grid-cols-2 gap-3">
          {/* Age field */}
          <div className="space-y-1.5">
            <label htmlFor="signup-age" className="text-[9px] font-bold tracking-wider text-[#ff5a5a] font-mono block">
              AGE
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
                <Calendar className="w-4 h-4" />
              </span>
              <input
                id="signup-age"
                type="number"
                min={18}
                max={120}
                value={Number.isFinite(age) && age > 0 ? age : ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (error) setError("");
                  if (raw === "") {
                    setAge(Number.NaN);
                    return;
                  }
                  setAge(parseInt(raw, 10));
                }}
                placeholder="24"
                className="w-full h-11 pl-11 pr-4 bg-white border border-gray-150 rounded-full text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#ff4c62] transition-all"
              />
            </div>
          </div>

          {/* Gender select field */}
          <div className="space-y-1.5">
            <label htmlFor="signup-gender" className="text-[9px] font-bold tracking-wider text-[#ff5a5a] font-mono block">
              GENDER
            </label>
            <div className="relative">
              <select
                id="signup-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full h-11 px-4 bg-white border border-gray-150 rounded-full text-sm text-gray-800 appearance-none focus:outline-none focus:border-[#ff4c62] transition-all"
              >
                <option value="Select">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
              </select>
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
                <ChevronDown className="w-4 h-4" />
              </span>
            </div>
          </div>
        </div>

        {/* Interests selection */}
        <div className="space-y-1.5">
          <label className="text-[9px] font-bold tracking-wider text-[#ff5a5a] font-mono block">
            INTERESTS
          </label>
          <div className="flex flex-wrap gap-2 pt-1">
            {availableInterests.map((interest) => {
              const isSelected = selectedInterests.includes(interest);
              return (
                <button
                  type="button"
                  key={interest}
                  onClick={() => toggleInterest(interest)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-200 flex items-center gap-1 cursor-pointer ${
                    isSelected
                      ? "bg-gradient-to-r from-[#ff6b6b] to-[#ff4c62] text-white shadow-sm scale-105"
                      : "bg-white text-gray-600 border border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <span>{interest}</span>
                  {isSelected && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Password input */}
        <div className="space-y-1.5">
          <label className="text-[9px] font-bold tracking-wider text-[#ff5a5a] font-mono block">
            PASSWORD
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
              <Lock className="w-4 h-4" />
            </span>
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-11 pl-11 pr-12 bg-white border border-gray-150 rounded-full text-sm text-gray-800 focus:outline-none focus:border-[#ff4c62] transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* General input error block */}
        {error && (
          <p role="alert" className="text-xs text-rose-500 font-medium text-center bg-rose-50/50 py-1 rounded-full border border-rose-100">
            {error}
          </p>
        )}

        {/* Signup trigger Button */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full h-12 rounded-full bg-gradient-to-r from-[#ff7550] to-[#ff4260] text-white font-semibold flex items-center justify-center gap-2 shadow-lg shadow-rose-500/10 hover:shadow-rose-500/20 active:scale-[0.98] transition-all cursor-pointer pt-0.5 disabled:opacity-60"
        >
          <span>Create Account</span>
          <ArrowRight className="w-4.5 h-4.5" />
        </button>

      </form>

      {/* Footer login trigger */}
      <div className="text-center pt-3 pb-1">
        <p className="text-xs text-gray-500">
          Already part of the nest?{" "}
          <button
            type="button"
            onClick={() => onNavigate(AppScreen.LOGIN)}
            className="text-[#ff4c62] font-bold hover:underline cursor-pointer"
          >
            Login
          </button>
        </p>
      </div>

    </div>
  );
}
