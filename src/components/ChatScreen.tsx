import React, { useState, useEffect, useRef } from "react";
import { Heart, ArrowLeft, MoreVertical, Plus, Camera, Send, X, Shield, Eye, Lock, Check } from "lucide-react";
import { ChatMessage, MatchedFriend, UserProfile } from "../types";

interface ChatScreenProps {
  userProfile: UserProfile;
  matchedFriend: MatchedFriend;
  onExit: () => void;
  onSkip: () => void;
}

export default function ChatScreen({ userProfile, matchedFriend, onExit, onSkip }: ChatScreenProps) {
  // Timer state (starting at 90 seconds, as in Image 5: "00:82" shown, let's start at 90)
  const [secondsLeft, setSecondsLeft] = useState<number>(90);
  const [isSafeZone, setIsSafeZone] = useState<boolean>(false);
  const [isEncrypting, setIsEncrypting] = useState<boolean>(false);
  const [inputText, setInputText] = useState<string>("");
  const [showViewOnceModal, setShowViewOnceModal] = useState<boolean>(false);
  const [viewOnceStatus, setViewOnceStatus] = useState<"unread" | "opened">("unread");
  const [modalTimer, setModalTimer] = useState<number>(5);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Default initial message history matching the mockup (Image 5)
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "msg-1",
      sender: "matched",
      text: "Suna hai TalkieNest pe signals kabhi save nahi hotay?",
      timestamp: "12:04 AM"
    },
    {
      id: "msg-2",
      sender: "user",
      text: "Bilkul. 90 seconds and poof. Ghost identity forever.",
      timestamp: "12:04 AM"
    },
    {
      id: "msg-3",
      sender: "matched",
      text: "VIEW ONCE",
      timestamp: "12:05 AM",
      type: "view-once"
    },
    {
      id: "msg-4",
      sender: "matched",
      text: "Impressive. Toh phir, \"Safe\" zone mein move karein ya \"Skip\" karkay agla target?",
      timestamp: "12:05 AM"
    }
  ]);

  // Handle countdown timer
  useEffect(() => {
    if (isSafeZone || secondsLeft <= 0) return;

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          // Handle automatic timeout
          alert("Time's up! Ghost protocol initiated. Poof! Your connection has been wiped cleanly.");
          onExit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [secondsLeft, isSafeZone, onExit]);

  // Scroll to bottom whenever messages list or encrypting state changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isEncrypting]);

  // View once countdown handler
  useEffect(() => {
    let t: NodeJS.Timeout;
    if (showViewOnceModal && modalTimer > 0) {
      t = setTimeout(() => {
        setModalTimer(prev => prev - 1);
      }, 1000);
    } else if (showViewOnceModal && modalTimer === 0) {
      setShowViewOnceModal(false);
      setViewOnceStatus("opened");
    }
    return () => clearTimeout(t);
  }, [showViewOnceModal, modalTimer]);

  const formatTimer = (secs: number) => {
    const mm = String(Math.floor(secs / 60)).padStart(2, "0");
    const ss = String(secs % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  };

  // View once dynamic action
  const handleOpenViewOnce = () => {
    if (viewOnceStatus === "opened") return;
    setModalTimer(5);
    setShowViewOnceModal(true);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isEncrypting) return;

    const userMsgText = inputText;
    setInputText("");

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    // 1. Add User Message
    const userMsg: ChatMessage = {
      id: `msg-user-${Date.now()}`,
      sender: "user",
      text: userMsgText,
      timestamp: timeStr
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setIsEncrypting(true);

    try {
      // 2. Call backend Express Gemini API
      const response = await fetch("/api/chat/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({
            sender: m.sender,
            text: m.text
          })),
          matchedName: matchedFriend.name,
          matchedTags: matchedFriend.interests
        })
      });

      const data = await response.json();
      
      // Artificial delay for organic feeling
      await new Promise(r => setTimeout(r, 800));

      const matchedReply: ChatMessage = {
        id: `msg-matched-${Date.now()}`,
        sender: "matched",
        text: data.text || "I am listening. Let's talk more!",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };

      setMessages(prev => [...prev, matchedReply]);
    } catch (err) {
      console.error("Failed to fetch match reply from server:", err);
      // Fail gracefully with a friendly mock response
      const fallbackReply: ChatMessage = {
        id: `msg-matched-${Date.now()}`,
        sender: "matched",
        text: "Sahi keh rahe ho! Ephemeral connections are indeed amazing.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };
      setMessages(prev => [...prev, fallbackReply]);
    } finally {
      setIsEncrypting(false);
    }
  };

  // Lock "Safe Zone" and disable the ephemeral timer
  const handleAgreeContinue = () => {
    setIsSafeZone(true);
    const systemMsg: ChatMessage = {
      id: `msg-sys-${Date.now()}`,
      sender: "system",
      text: "🔒 SAFE ZONE CONNECTED: Both matched identities have agreed to save this secure channel. Timer locked.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    };
    setMessages(prev => [...prev, systemMsg]);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0b0f17] text-gray-100 select-none h-full relative overflow-hidden">
      
      {/* 1. Header Navigation Bar */}
      <header className="h-14 bg-[#111722] border-b border-[#1b2536] px-4 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-2">
          <button 
            onClick={onExit}
            className="p-1 hover:bg-[#1b2536] rounded-full text-gray-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          
          <div>
            {/* Friend ID and Active Tags */}
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-[#ff4c62] rounded-full animate-ping"></span>
              <h4 className="text-xs font-bold tracking-wider text-gray-200 font-mono">
                {matchedFriend.name}
              </h4>
            </div>
            <div className="flex gap-1 mt-0.5">
              {matchedFriend.interests.slice(0, 3).map((tag) => (
                <span key={tag} className="text-[9px] bg-[#1a2333] px-1.5 py-0.5 rounded text-gray-400 font-mono">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Ephemeral Timer Indicator Badge (Glow pill as shown in Image 5) */}
        <div className="flex items-center">
          <div className={`px-3 py-1 bg-black/60 rounded-full border border-rose-500/40 text-rose-400 font-mono text-xs font-bold shadow-[0_0_10px_rgba(244,63,94,0.15)] flex items-center gap-1.5 transition-all duration-300 ${isSafeZone ? 'border-emerald-500/40 text-emerald-400' : ''}`}>
            {isSafeZone ? (
              <>
                <Shield className="w-3 h-3 text-emerald-400 animate-pulse" />
                <span>SECURE</span>
              </>
            ) : (
              <>
                <span className="w-1.5 h-1.5 bg-rose-500 rounded-full animate-ping"></span>
                <span>{formatTimer(secondsLeft)}</span>
              </>
            )}
          </div>
        </div>

        {/* Options vertical dots menu */}
        <button 
          onClick={() => alert("TalkieNest Peer Settings (ID: " + matchedFriend.id + ")")}
          className="p-1 text-gray-400 hover:text-white cursor-pointer"
        >
          <MoreVertical className="w-5 h-5" />
        </button>
      </header>

      {/* 2. Messages Chat Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-4 no-scrollbar pb-32">
        {messages.map((msg) => {
          if (msg.sender === "system") {
            return (
              <div key={msg.id} className="text-center my-3 animate-fade-in">
                <span className="inline-block px-4 py-1.5 bg-emerald-950/40 border border-emerald-800/50 text-[10px] text-emerald-400 font-bold rounded-full font-mono">
                  {msg.text}
                </span>
              </div>
            );
          }

          const isUser = msg.sender === "user";

          return (
            <div 
              key={msg.id} 
              className={`flex flex-col max-w-[80%] ${isUser ? "ml-auto items-end" : "mr-auto items-start"}`}
            >
              {/* Special rendering for view-once card */}
              {msg.type === "view-once" ? (
                <div 
                  onClick={handleOpenViewOnce}
                  className={`w-40 h-40 bg-[#161f30] border rounded-3xl p-5 flex flex-col items-center justify-between text-center transition-all shadow-md cursor-pointer group ${
                    viewOnceStatus === "opened"
                      ? "border-gray-800 opacity-55 cursor-not-allowed"
                      : "border-rose-500/20 hover:border-rose-500/40"
                  }`}
                >
                  <div className="flex-1 flex items-center justify-center">
                    <Heart className={`w-12 h-12 text-[#ff4c62] ${viewOnceStatus === "unread" ? "fill-[#ff4c62] animate-bounce" : "opacity-30"}`} />
                  </div>
                  <div className="text-[10px] font-bold tracking-wider uppercase font-mono text-gray-400">
                    {viewOnceStatus === "unread" ? "VIEW ONCE" : "OPENED ✓"}
                  </div>
                </div>
              ) : (
                /* Standard text chat bubble */
                <div 
                  className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                    isUser 
                      ? "bg-gradient-to-r from-[#ff6050] to-[#ff4260] text-white rounded-tr-none shadow-sm shadow-rose-500/10" 
                      : "bg-[#18202d] text-gray-200 rounded-tl-none border border-[#212b3c]"
                  }`}
                >
                  {msg.text}
                </div>
              )}

              {/* Message timestamp indicator line */}
              <span className="text-[9px] text-gray-500 mt-1 px-1 font-mono">
                {msg.timestamp}
              </span>
            </div>
          );
        })}

        {/* Typing Encryption Indicator */}
        {isEncrypting && (
          <div className="flex flex-col mr-auto max-w-[80%] items-start animate-pulse">
            <div className="px-4 py-2.5 bg-[#121924] rounded-2xl rounded-tl-none border border-[#1b2536] text-[11px] text-emerald-400 font-mono flex items-center gap-2">
              <span className="flex gap-1">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce"></span>
              </span>
              <span>{matchedFriend.name} is encrypting...</span>
            </div>
          </div>
        )}

        {/* Scroll helper */}
        <div ref={messagesEndRef} />
      </div>

      {/* 3. Action Control Bar (Lock & Skip buttons floating above input) */}
      <div className="absolute bottom-16 inset-x-0 px-4 py-2 bg-gradient-to-t from-[#0b0f17] via-[#0b0f17]/95 to-transparent flex gap-3.5 z-20">
        {/* Skip Friend Capsule Button */}
        <button
          onClick={onSkip}
          className="flex-1 h-11 bg-[#151d2a] hover:bg-[#1e293a] border border-gray-800 text-gray-400 hover:text-white rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4 text-rose-500 stroke-[3px]" />
          <span>SKIP FRIEND</span>
        </button>

        {/* Agree/Lock Connection Capsule Button */}
        <button
          onClick={handleAgreeContinue}
          disabled={isSafeZone}
          className={`flex-1 h-11 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer ${
            isSafeZone 
              ? "bg-emerald-950/50 border border-emerald-800/40 text-emerald-400 cursor-not-allowed"
              : "bg-gradient-to-r from-[#ff6a50] to-[#ff4260] text-white hover:opacity-95 shadow-rose-500/10"
          }`}
        >
          <Heart className={`w-4 h-4 ${isSafeZone ? 'fill-emerald-400' : 'fill-white animate-pulse'}`} />
          <span>{isSafeZone ? "AGREED" : "AGREE TO CONTINUE"}</span>
        </button>
      </div>

      {/* 4. Chat Text Entry Input Bar */}
      <div className="absolute bottom-0 inset-x-0 p-3 bg-[#111722] border-t border-[#1b2536] z-30 flex items-center gap-2">
        {/* Rounded Left Action button (Plus) */}
        <button 
          type="button"
          onClick={() => alert("Simulation detail: Plus button menu triggered!")}
          className="w-10 h-10 bg-[#1b2536] hover:bg-[#253247] text-gray-300 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-5 h-5" />
        </button>

        {/* Input Text Form */}
        <form onSubmit={handleSendMessage} className="flex-1 flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Paighaam likhain..."
              className="w-full h-10 pl-4 pr-11 bg-[#1a2333] border border-[#26344d] rounded-full text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-rose-500 transition-all font-sans"
            />
            {/* Camera action icon inside right input */}
            <button
              type="button"
              onClick={() => alert("Simulation detail: Camera/Image select triggered!")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 p-1 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
            </button>
          </div>

          {/* Send gradient square button */}
          <button
            type="submit"
            disabled={!inputText.trim()}
            className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md transition-all shrink-0 cursor-pointer ${
              inputText.trim() 
                ? "bg-gradient-to-tr from-[#ff6050] to-[#ff4260] shadow-rose-500/15 active:scale-95" 
                : "bg-gray-800 text-gray-500 cursor-not-allowed"
            }`}
          >
            <Send className="w-4.5 h-4.5 stroke-[2.5px]" />
          </button>
        </form>
      </div>

      {/* VIEW ONCE DIALOG MODAL SIMULATION */}
      {showViewOnceModal && (
        <div className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center p-6 z-50 animate-fade-in">
          {/* Top Timer Bar */}
          <div className="absolute top-8 right-6 flex items-center gap-2 bg-red-950/40 border border-red-900/40 px-3.5 py-1 rounded-full">
            <span className="w-2 h-2 bg-rose-500 rounded-full animate-ping"></span>
            <span className="text-xs font-bold text-rose-400 font-mono">Disappearing in {modalTimer}s</span>
          </div>

          <div className="w-full max-w-xs space-y-4 text-center">
            {/* Simulated photographic matched image */}
            <div className="aspect-square bg-gradient-to-tr from-purple-900/60 via-indigo-950/80 to-rose-950/60 rounded-[32px] border border-rose-500/20 shadow-[0_0_30px_rgba(244,63,94,0.1)] flex items-center justify-center p-6 relative overflow-hidden group">
              <div className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-45 mix-blend-overlay" style={{ backgroundImage: `url('https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&q=80&w=600')` }}></div>
              <div className="z-10 space-y-2">
                <Heart className="w-16 h-16 text-rose-500 mx-auto fill-rose-500/20 animate-pulse" />
                <p className="text-sm font-semibold tracking-wide text-rose-200">Hello from {matchedFriend.name}!</p>
                <p className="text-xs text-gray-400 leading-relaxed font-mono">"Secure memories, never saved."</p>
              </div>
            </div>
            
            <div className="space-y-1">
              <h5 className="text-sm font-bold text-gray-200">View Once Secure Image</h5>
              <p className="text-[10px] text-gray-500 font-mono">TalkieNest Ephemeral Protocol active • No screenshots allowed</p>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
