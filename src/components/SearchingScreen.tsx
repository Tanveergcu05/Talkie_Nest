import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

interface SearchingScreenProps {
  onCancel: () => void;
  onMatched: () => void;
}

export default function SearchingScreen({ onCancel, onMatched }: SearchingScreenProps) {
  const [nodes, setNodes] = useState<number>(1418);
  const [latency, setLatency] = useState<number>(30);
  const onMatchedRef = useRef(onMatched);
  onMatchedRef.current = onMatched;

  useEffect(() => {
    // Simulated live node count changes slightly
    const interval = setInterval(() => {
      setNodes(prev => prev + Math.floor(Math.random() * 5) - 2);
      setLatency(prev => Math.max(22, Math.min(45, prev + Math.floor(Math.random() * 3) - 1)));
    }, 1000);

    // After 3 seconds, match found!
    const matchTimeout = setTimeout(() => {
      onMatchedRef.current();
    }, 3200);

    return () => {
      clearInterval(interval);
      clearTimeout(matchTimeout);
    };
  }, []);

  return (
    <div className="flex-1 flex flex-col justify-between bg-gradient-to-b from-[#fffaf9] via-[#fff5f4] to-[#ffeceb] px-6 py-8 relative select-none text-center">
      
      {/* Top Section */}
      <div className="space-y-1 mt-4">
        <h4 className="text-xs font-bold tracking-[0.2em] text-[#b33c49] font-mono uppercase">
          SEARCHING FOR FRIENDS
          <span className="inline-flex gap-0.5 ml-1">
            <span className="w-1.5 h-1.5 bg-[#b33c49] rounded-full animate-bounce [animation-delay:-0.3s]"></span>
            <span className="w-1.5 h-1.5 bg-[#b33c49] rounded-full animate-bounce [animation-delay:-0.15s]"></span>
            <span className="w-1.5 h-1.5 bg-[#b33c49] rounded-full animate-bounce"></span>
          </span>
        </h4>
      </div>

      {/* Centered Sonar Radar Animation */}
      <div className="relative w-64 h-64 mx-auto flex items-center justify-center my-auto">
        {/* Pulsing Concentric Outer Ring */}
        <div className="absolute w-60 h-60 rounded-full border border-red-200/40 animate-ping-slow [animation-delay:0.5s]"></div>
        <div className="absolute w-44 h-44 rounded-full border border-red-300/30 animate-ping-slow"></div>

        {/* Radar concentric circular grid */}
        <div className="absolute w-56 h-56 rounded-full border border-rose-300/15 flex items-center justify-center">
          <div className="w-40 h-40 rounded-full border border-rose-300/20 flex items-center justify-center">
            <div className="w-24 h-24 rounded-full border border-rose-300/25 flex items-center justify-center">
              <div className="w-8 h-8 rounded-full border border-rose-300/35"></div>
            </div>
          </div>
        </div>

        {/* Crosshair horizontal/vertical line guides */}
        <div className="absolute w-56 h-px bg-rose-300/10"></div>
        <div className="absolute h-56 w-px bg-rose-300/10"></div>

        {/* Dynamic Sweeping Radar segment (SVG) */}
        <svg className="absolute w-56 h-56 animate-spin [animation-duration:3.5s] origin-center text-rose-500" viewBox="0 0 100 100">
          <defs>
            <radialGradient id="radar-sweep" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.3" />
              <stop offset="60%" stopColor="currentColor" stopOpacity="0.08" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Sweeper Arc */}
          <path
            d="M 50 50 L 50 0 A 50 50 0 0 1 100 50 Z"
            fill="url(#radar-sweep)"
          />
          {/* Sweeper Line Edge */}
          <line x1="50" y1="50" x2="50" y2="0" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.8" />
          
          {/* Glowing matching node markers blinking on sweep */}
          <circle cx="20" cy="30" r="2.5" className="fill-rose-500 animate-pulse" />
          <circle cx="75" cy="40" r="3" className="fill-rose-500 animate-pulse [animation-delay:0.8s]" />
          <circle cx="40" cy="80" r="2" className="fill-rose-400 animate-pulse [animation-delay:0.4s]" />
        </svg>

        {/* Center glowing core matching beacon */}
        <div className="relative w-4 h-4 bg-gradient-to-tr from-[#ff6050] to-[#ff4c62] rounded-full shadow-md shadow-rose-500/50"></div>
      </div>

      {/* Searching Status Label */}
      <div className="space-y-4">
        <div>
          <h3 className="text-2xl font-bold tracking-tight text-gray-800 font-display">
            Searching
          </h3>
        </div>

        {/* Divider Stats Row */}
        <div className="flex items-center justify-center max-w-[200px] mx-auto text-xs font-mono font-medium text-gray-400 border-t border-b border-rose-100 py-3">
          <div className="flex-1 text-center">
            <span className="block text-[9px] uppercase tracking-wider text-gray-400">LATENCY</span>
            <span className="text-sm font-bold text-[#ff4c62] mt-0.5 block">{latency}ms</span>
          </div>
          <div className="w-px h-8 bg-rose-100 mx-2"></div>
          <div className="flex-1 text-center">
            <span className="block text-[9px] uppercase tracking-wider text-gray-400 font-mono">NODES</span>
            <span className="text-sm font-bold text-gray-700 mt-0.5 block">{nodes}</span>
          </div>
        </div>
      </div>

      {/* Cancel button capsule */}
      <div className="pt-4">
        <button
          onClick={onCancel}
          className="w-full h-12 max-w-[220px] mx-auto rounded-full bg-white text-[#b33c49] font-bold border border-[#ffccd0] flex items-center justify-center gap-2 hover:bg-rose-50/40 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-rose-100"
        >
          <X className="w-4 h-4 stroke-[3px]" />
          <span className="text-xs uppercase tracking-wider font-mono">CANCEL SEARCH</span>
        </button>
      </div>

    </div>
  );
}
