import React, { useState } from "react";
import { Smartphone, Monitor, Wifi, Battery, Signal, RefreshCw, HelpCircle } from "lucide-react";

interface PhoneContainerProps {
  children: React.ReactNode;
  onReset: () => void;
}

export default function PhoneContainer({ children, onReset }: PhoneContainerProps) {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  return (
    <div className="min-h-screen bg-gradient-to-tr from-[#fcf7f6] via-[#f7eeee] to-[#fcf6f5] flex flex-col items-center justify-between p-4 md:p-6 select-none relative bg-grid-pattern overflow-hidden">
      
      {/* Top Banner & Control Bar */}
      <header className="w-full max-w-4xl flex flex-col md:flex-row items-center justify-between gap-4 mb-4 z-10">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-tr from-rose-500 to-orange-400 rounded-xl text-white shadow-md">
            <Smartphone className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-gray-800 font-display">
              TalkieNest App Mockup
            </h1>
            <p className="text-xs text-gray-500 font-mono">
              Interactive Web Simulation • React &amp; TypeScript
            </p>
          </div>
        </div>

        {/* View Mode Switcher and Control Actions */}
        <div className="flex items-center gap-2 bg-white/80 backdrop-blur-md px-3 py-1.5 rounded-full shadow-sm border border-orange-100">
          <button
            onClick={() => setIsFullscreen(false)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all ${
              !isFullscreen
                ? "bg-gradient-to-r from-rose-500 to-orange-400 text-white shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
            title="Switch to Mobile Frame View"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Mobile Frame</span>
          </button>
          <button
            onClick={() => setIsFullscreen(true)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all ${
              isFullscreen
                ? "bg-gradient-to-r from-rose-500 to-orange-400 text-white shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
            title="Switch to Full Width View"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>Full Canvas</span>
          </button>
          
          <div className="w-px h-4 bg-orange-100 mx-1"></div>
          
          <button
            onClick={onReset}
            className="p-1 hover:bg-orange-50 rounded-full text-gray-500 hover:text-rose-500 transition-colors"
            title="Reset Simulation State"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 w-full flex items-center justify-center py-2 z-10">
        {isFullscreen ? (
          /* Full Canvas View - Styled like a responsive web view with standard mobile aspect ratios but stretched */
          <div className="w-full max-w-md h-[840px] bg-white rounded-3xl shadow-2xl overflow-hidden border border-orange-100 flex flex-col relative animate-fade-in transition-all duration-300">
            {children}
          </div>
        ) : (
          /* High-Fidelity iPhone Mockup Frame */
          <div className="relative mx-auto transition-all duration-300 transform scale-95 md:scale-100">
            {/* Outer Bezel */}
            <div className="relative w-[390px] h-[812px] rounded-[55px] bg-[#1a1818] p-3.5 shadow-[0_25px_60px_-15px_rgba(244,63,94,0.18)] border-[3px] border-[#3a3535] flex flex-col justify-between overflow-hidden">
              
              {/* Screen Content Wrapper */}
              <div className="relative flex-1 w-full h-full rounded-[41px] bg-white overflow-hidden flex flex-col">
                
                {/* Simulated Device Header (Status Bar) */}
                <div className="absolute top-0 inset-x-0 h-11 px-6 flex items-center justify-between z-50 text-gray-900 font-sans text-xs font-medium pointer-events-none">
                  {/* Left: Time */}
                  <span className="text-[13px] tracking-tight">9:41</span>
                  
                  {/* Center Dynamic Island / Notch */}
                  <div className="absolute top-2 left-1/2 -translate-x-1/2 w-28 h-5.5 bg-black rounded-full flex items-center justify-between px-2.5 z-50">
                    <div className="w-2.5 h-2.5 bg-[#121212] rounded-full ring-2 ring-gray-950/20"></div>
                    <div className="w-10 h-1.5 bg-[#1c1c1c] rounded-full"></div>
                    <div className="w-1.5 h-1.5 bg-[#121212] rounded-full ring-2 ring-gray-950/20"></div>
                  </div>
                  
                  {/* Right: Status Icons */}
                  <div className="flex items-center gap-1.5 text-gray-800">
                    <Signal className="w-3.5 h-3.5 fill-current" />
                    <Wifi className="w-3.5 h-3.5" />
                    <Battery className="w-4.5 h-4.5" />
                  </div>
                </div>

                {/* Actual Application Router/Views */}
                <div className="flex-1 h-full w-full pt-11 flex flex-col relative overflow-hidden bg-white">
                  {children}
                </div>
                
                {/* Simulated Home Indicator Bar */}
                <div className="absolute bottom-1.5 inset-x-0 flex justify-center z-50 pointer-events-none">
                  <div className="w-32 h-1 bg-gray-400 rounded-full"></div>
                </div>
              </div>

              {/* Speaker & Physical Detail Accents */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-3 bg-[#1a1818] rounded-b-xl z-55 flex items-center justify-center">
                <div className="w-16 h-1 bg-[#2d2a2a] rounded-full"></div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer Details */}
      <footer className="w-full text-center mt-4 text-[10px] text-gray-400 font-mono z-10 flex flex-col items-center gap-1">
        <div>TalkieNest • EPHEMERAL SECURE CONNECTION PROTOCOL v2.4</div>
        <div className="flex items-center gap-1 text-gray-500">
          <HelpCircle className="w-3 h-3 text-orange-400" />
          <span>Double-click standard buttons or use inputs to trigger navigation states!</span>
        </div>
      </footer>
    </div>
  );
}
