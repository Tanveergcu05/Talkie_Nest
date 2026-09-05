import React, { useState, useEffect, useRef } from "react";
import { Heart, ArrowLeft, MoreVertical, Plus, Camera, Send, X, Shield, Eye, Lock, Check, Trash2, ShieldAlert, Coins, Sparkles, Mic, MapPin, Gift, Gamepad2, Volume2 } from "lucide-react";
import { ChatMessage, MatchedFriend, UserProfile } from "../types";

interface ChatScreenProps {
  userProfile: UserProfile;
  matchedFriend: MatchedFriend;
  onExit: () => void;
  onSkip: () => void;
}

export default function ChatScreen({ userProfile, matchedFriend, onExit, onSkip }: ChatScreenProps) {
  // Timer state
  const [secondsLeft, setSecondsLeft] = useState<number>(90);
  const [isSafeZone, setIsSafeZone] = useState<boolean>(false);
  const [isEncrypting, setIsEncrypting] = useState<boolean>(false);
  const [inputText, setInputText] = useState<string>(prev => "");
  const [showViewOnceModal, setShowViewOnceModal] = useState<boolean>(false);
  const [viewOnceStatus, setViewOnceStatus] = useState<"unread" | "opened">("unread");
  const [modalTimer, setModalTimer] = useState<number>(5);

  // Advanced features state
  const [showMenuDropdown, setShowMenuDropdown] = useState<boolean>(false);
  const [showPremiumCameraModal, setShowPremiumCameraModal] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [coinBalance, setCoinBalance] = useState<number>(420);
  const [showDeleteOverlay, setShowDeleteOverlay] = useState<boolean>(false);
  const [deleteActionType, setDeleteActionType] = useState<"me" | "everyone" | null>(null);
  const [showPlusMenu, setShowPlusMenu] = useState<boolean>(false);

  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Helper to determine gender suffix
  const getGenderSuffix = (genderStr: string) => {
    const g = genderStr.toLowerCase();
    if (g === "male" || g === "boy") return "-boy";
    if (g === "female" || g === "girl") return "-girl";
    return "-fluid";
  };

  // Matched Friend with Gender suffix
  const friendDisplayId = `${matchedFriend.name}${getGenderSuffix(matchedFriend.gender)}`;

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

  // Handle countdown timer without recreating the interval every second
  useEffect(() => {
    if (isSafeZone) return undefined;

    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [isSafeZone]);

  useEffect(() => {
    if (isSafeZone || secondsLeft > 0) return;
    window.alert("Time's up! Ghost protocol initiated. Poof! Your connection has been wiped cleanly.");
    onExitRef.current();
  }, [secondsLeft, isSafeZone]);

  // Scroll to bottom whenever messages list or encrypting state changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isEncrypting]);

  // View once countdown handler
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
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

    // RULE: Chat ma numeric number na send kar saky (No digits 0-9 allowed)
    const hasNumbers = /\d/.test(inputText);
    if (hasNumbers) {
      setErrorMessage("⚠️ Security Alert: Ephemeral rules restrict transmitting numeric digits to prevent sharing personal mobile numbers!");
      setTimeout(() => setErrorMessage(""), 4500);
      return;
    }

    const userMsgText = inputText;
    setInputText("");
    setErrorMessage("");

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
      const response = await fetch("/api/chat/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages.map((m) => ({
            sender: m.sender,
            text: m.text
          })),
          matchedName: friendDisplayId,
          matchedTags: matchedFriend.interests
        })
      });

      const data = await response.json();
      
      await new Promise(r => setTimeout(r, 800));

      const matchedReply: ChatMessage = {
        id: `msg-matched-${Date.now()}`,
        sender: "matched",
        text: data.text || "I am listening. Let's talk more!",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      };

      setMessages(prev => [...prev, matchedReply]);
    } catch (err) {
      console.error("Failed to fetch match reply:", err);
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

  // Execute clean wipe simulation
  const executeDeleteAction = () => {
    if (deleteActionType === "everyone") {
      setIsEncrypting(true);
      setShowDeleteOverlay(true);
      setTimeout(() => {
        alert("💥 Wiping sequence executed successfully! Conversation deleted for everyone and connection terminated cleanly.");
        onExit();
      }, 2000);
    } else {
      // Delete for me
      setMessages([]);
      setShowDeleteOverlay(false);
      alert("✓ Conversation history cleared locally.");
    }
    setShowMenuDropdown(false);
  };

  // Pre-configured questions and icebreakers
  const TRUTH_DARES = [
    "Truth: What is the most embarrassing nickname you have ever had?",
    "Dare: Send your favorite song's lyrics right now!",
    "Truth: If you could disappear and start a new identity, what would your name be?",
    "Dare: Speak in a funny accent for your next audio message simulation!",
    "Truth: What is your secret green-flag in a companion?",
  ];

  const ICEBREAKERS = [
    "Suna hai ephemeral chats me dil ki baat asani se nikal jati hai. True?",
    "If our chat vanishes in 90 seconds, what is one thing we must remember?",
    "Chai vs Coffee? The ultimate test of peer compatibility!",
    "Any secret hidden spots in your city that tourists don't know about?",
    "What was the last movie that made you think for days?",
  ];

  // sendSpecialMessage function
  const sendSpecialMessage = (typePrefix: string, payloadText: string) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const newMsg: ChatMessage = {
      id: `msg-spec-${Date.now()}`,
      sender: "user",
      text: `${typePrefix} ${payloadText}`,
      timestamp: timeStr
    };
    setMessages(prev => [...prev, newMsg]);
    setShowPlusMenu(false);

    // Simulate response
    setIsEncrypting(true);
    setTimeout(async () => {
      let replyText = "Arey waah! Yeh protocol sahi hai.";
      if (typePrefix === "[AUDIO]") {
        replyText = "🎙️ Suna mene! Kaafi pyaari aawaz hai aur disappearing audio perfectly scrambled.";
      } else if (typePrefix === "[LOCATION]") {
        replyText = "📍 Secure location marker received. Scrambling GPS coordinates...";
      } else if (typePrefix === "[GIFT]") {
        replyText = "💰 Aww shukriya! Itne saare coins dene ke liye. You are so generous!";
      } else if (typePrefix === "[GAME]") {
        replyText = "🔥 Haha, challenge accepted! Maza aa gaya yeh game khel kar.";
      }

      setMessages(prev => [...prev, {
        id: `msg-spec-reply-${Date.now()}`,
        sender: "matched",
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      }]);
      setIsEncrypting(false);
    }, 1600);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0b0f17] text-gray-100 select-none h-full relative overflow-hidden">
      
      {/* 1. Header Navigation Bar */}
      <header className="h-14 bg-[#111722] border-b border-[#1b2536] px-4 flex items-center justify-between shrink-0 z-10 relative">
        <div className="flex items-center gap-2">
          <button 
            type="button"
            onClick={onExit}
            title="Leave chat"
            className="p-1 hover:bg-[#1b2536] rounded-full text-gray-400 hover:text-white cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          
          <div>
            {/* Friend ID and Active Tags */}
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-[#ff4c62] rounded-full animate-ping"></span>
              <h4 className="text-xs font-bold tracking-wider text-gray-200 font-mono">
                {friendDisplayId}
              </h4>
            </div>
            <div className="flex gap-1 mt-0.5">
              {matchedFriend.interests.slice(0, 2).map((tag) => (
                <span key={tag} className="text-[9px] bg-[#1a2333] px-1.5 py-0.5 rounded text-gray-400 font-mono">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Ephemeral Timer Indicator Badge */}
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
        <div className="relative">
          <button 
            type="button"
            onClick={() => setShowMenuDropdown(!showMenuDropdown)}
            title="Chat options"
            className="p-1.5 text-gray-400 hover:text-white hover:bg-[#1b2536] rounded-full cursor-pointer transition-colors"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {/* Senior UI-crafted Settings Dropdown Panel */}
          {showMenuDropdown && (
            <div className="absolute right-0 top-11 w-52 bg-[#121926] border border-gray-800 rounded-2xl shadow-2xl p-2.5 z-50 animate-fade-in text-xs space-y-1">
              <div className="px-2.5 py-1.5 text-[9px] font-bold text-gray-500 tracking-wider uppercase font-mono border-b border-gray-800">
                CONNECTION PROTOCOLS
              </div>
              
              {/* Trigger view once memory */}
              <button
                onClick={() => {
                  handleOpenViewOnce();
                  setShowMenuDropdown(false);
                }}
                className="w-full text-left px-2.5 py-2 hover:bg-rose-950/20 hover:text-rose-400 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#ff4c62]" />
                <span>Trigger View Once Media</span>
              </button>

              {/* Delete chat history locally */}
              <button
                onClick={() => {
                  setDeleteActionType("me");
                  setShowDeleteOverlay(true);
                  setShowMenuDropdown(false);
                }}
                className="w-full text-left px-2.5 py-2 hover:bg-gray-800/60 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-gray-400" />
                <span>Delete Chat for Me</span>
              </button>

              {/* Premium Delete for everyone */}
              <button
                onClick={() => {
                  setDeleteActionType("everyone");
                  setShowDeleteOverlay(true);
                  setShowMenuDropdown(false);
                }}
                className="w-full text-left px-2.5 py-2 hover:bg-red-950/30 hover:text-red-400 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
                <span>Delete for Everyone</span>
              </button>

              {/* Ephemeral Report option */}
              <button
                onClick={() => {
                  alert("User reported anonymously. Coordinates scrambled!");
                  onSkip();
                }}
                className="w-full text-left px-2.5 py-2 hover:bg-gray-800/40 text-gray-400 hover:text-white rounded-xl flex items-center gap-2 transition-colors cursor-pointer border-t border-gray-800/50 pt-2"
              >
                <X className="w-3.5 h-3.5" />
                <span>Report &amp; Disconnect</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* 2. Messages Chat Feed */}
      <div className={`flex-1 overflow-y-auto px-4 py-5 space-y-4 no-scrollbar ${isSafeZone ? 'pb-20' : 'pb-32'}`}>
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
              className={`flex flex-col max-w-[80%] ${isUser ? "ml-auto items-end animate-fade-in" : "mr-auto items-start animate-fade-in"}`}
            >
              {/* Special rendering for view-once card */}
              {msg.type === "view-once" ? (
                <div 
                  onClick={handleOpenViewOnce}
                  className={`w-40 h-40 bg-[#161f30] border rounded-3xl p-5 flex flex-col items-center justify-between text-center transition-all shadow-md cursor-pointer group ${
                    viewOnceStatus === "opened"
                      ? "border-gray-800 opacity-55 cursor-not-allowed"
                      : "border-rose-500/20 hover:border-rose-500/40 hover:scale-102"
                  }`}
                >
                  <div className="flex-1 flex items-center justify-center">
                    <Heart className={`w-12 h-12 text-[#ff4c62] ${viewOnceStatus === "unread" ? "fill-[#ff4c62] animate-bounce" : "opacity-30"}`} />
                  </div>
                  <div className="text-[10px] font-bold tracking-wider uppercase font-mono text-gray-400">
                    {viewOnceStatus === "unread" ? "VIEW ONCE" : "OPENED ✓"}
                  </div>
                </div>
              ) : msg.text.startsWith("[AUDIO]") ? (
                /* Voice Player card */
                <div className={`px-4 py-3.5 rounded-2xl text-xs space-y-2 border transition-all ${
                  isUser 
                    ? "bg-gradient-to-tr from-amber-600 to-yellow-600 border-amber-500/30 text-white" 
                    : "bg-[#1c2436] border-amber-500/20 text-amber-200"
                }`}>
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => alert("🎙️ Playing encrypted ephemeral audio... 100% scrambled.")}
                      className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white cursor-pointer transition-transform active:scale-95"
                    >
                      <Volume2 className="w-4 h-4 text-white animate-pulse" />
                    </button>
                    <div>
                      <span className="block font-bold font-mono tracking-wide text-[10px] text-yellow-300 uppercase">DISAPPEARING VOICE</span>
                      <span className="text-[11px] opacity-90">{msg.text.replace("[AUDIO]", "").trim()}</span>
                    </div>
                  </div>
                </div>
              ) : msg.text.startsWith("[LOCATION]") ? (
                /* Location Card */
                <div className={`px-4 py-3 rounded-2xl text-xs space-y-2 border ${
                  isUser 
                    ? "bg-gradient-to-tr from-cyan-600 to-blue-600 border-cyan-500/30 text-white" 
                    : "bg-[#1c2436] border-cyan-500/20 text-cyan-200"
                }`}>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-5 h-5 text-cyan-300 animate-bounce mt-0.5 shrink-0" />
                    <div>
                      <span className="block font-bold tracking-wide font-mono text-[9px] text-cyan-300 uppercase">ENCRYPTED NODE MAP</span>
                      <span className="text-[11px] leading-snug">{msg.text.replace("[LOCATION]", "").trim()}</span>
                    </div>
                  </div>
                </div>
              ) : msg.text.startsWith("[GIFT]") ? (
                /* Golden Coins Envelope Gift Card */
                <div className="px-5 py-4 rounded-3xl text-xs bg-gradient-to-tr from-yellow-500/90 via-amber-600 to-orange-500 text-slate-950 border border-yellow-400/40 font-sans shadow-lg shadow-amber-500/10 space-y-3 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-12 h-12 bg-white/15 rounded-bl-full pointer-events-none"></div>
                  <div className="flex items-center gap-2.5">
                    <Gift className="w-6 h-6 text-yellow-100 fill-yellow-100 animate-bounce shrink-0" />
                    <div>
                      <span className="block font-bold tracking-widest font-mono text-[9px] text-yellow-100 uppercase">COIN TRANSFER SECURED</span>
                      <p className="font-extrabold text-sm text-white">{msg.text.replace("[GIFT]", "").trim()}</p>
                    </div>
                  </div>
                </div>
              ) : msg.text.startsWith("[GAME]") ? (
                /* Truth or Dare Card */
                <div className={`px-4.5 py-3.5 rounded-3xl text-xs space-y-2.5 border ${
                  isUser 
                    ? "bg-gradient-to-tr from-indigo-600 to-purple-600 border-indigo-500/30 text-white" 
                    : "bg-[#1a1f33] border-indigo-500/20 text-indigo-200"
                }`}>
                  <div className="flex items-center gap-2">
                    <Gamepad2 className="w-4 h-4 text-indigo-300 animate-spin-slow" />
                    <span className="font-bold tracking-widest font-mono text-[9px] text-indigo-300 uppercase">TRUTH OR DARE CHALLENGE</span>
                  </div>
                  <p className="text-[12px] leading-relaxed italic">"{msg.text.replace("[GAME]", "").trim()}"</p>
                </div>
              ) : (
                /* Standard text chat bubble */
                <div 
                  className={`px-4 py-3 rounded-2xl text-sm leading-relaxed transition-transform ${
                    isUser 
                      ? "bg-gradient-to-r from-[#ff6050] to-[#ff4260] text-white rounded-tr-none shadow-sm shadow-rose-500/10 hover:scale-101" 
                      : "bg-[#18202d] text-gray-200 rounded-tl-none border border-[#212b3c] hover:scale-101"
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
              <span>{friendDisplayId} is encrypting...</span>
            </div>
          </div>
        )}

        {/* Scroll helper */}
        <div ref={messagesEndRef} />
      </div>

      {/* 3. Action Control Bar (Lock & Skip buttons floating above input) */}
      {!isSafeZone && (
        <div className="absolute bottom-16 inset-x-0 px-4 py-2 bg-gradient-to-t from-[#0b0f17] via-[#0b0f17]/95 to-transparent flex gap-3.5 z-20 animate-fade-in">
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
      )}

      {/* 4. Chat Text Entry Input Bar */}
      <div className="absolute bottom-0 inset-x-0 p-3 bg-[#111722] border-t border-[#1b2536] z-30 flex flex-col gap-2">
        
        {/* PLUS OPTION ACTION DECK (As requested) */}
        {showPlusMenu && (
          <div className="bg-[#172030] border border-[#233148] rounded-2xl p-3.5 shadow-2xl animate-fade-in space-y-3 mb-1">
            <div className="flex items-center justify-between pb-2 border-b border-[#233148]">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                <span className="text-xs font-bold text-gray-200 tracking-wide font-mono uppercase">Premium Ephemeral Tools</span>
              </div>
              <span className="text-[10px] font-bold text-gray-500 font-mono">Wallet: {coinBalance} Sikka</span>
            </div>

            {/* Grid of options */}
            <div className="grid grid-cols-4 gap-2">
              {/* Option 1: Disappearing Voice */}
              <button
                type="button"
                onClick={() => sendSpecialMessage("[AUDIO]", "Ephemeral Voice Capsule (0:04)")}
                className="flex flex-col items-center gap-1.5 p-2 bg-[#1b2539] hover:bg-rose-950/20 hover:text-rose-400 rounded-xl transition-all cursor-pointer text-center group"
              >
                <div className="w-9 h-9 bg-amber-500/10 rounded-full flex items-center justify-center text-amber-400 group-hover:scale-105 transition-transform">
                  <Mic className="w-4 h-4" />
                </div>
                <span className="text-[9px] font-bold text-gray-400 block tracking-tight">Voice Note</span>
              </button>

              {/* Option 2: Secure Node Location */}
              <button
                type="button"
                onClick={() => sendSpecialMessage("[LOCATION]", "Secure Ephemeral Signal Node • Pakistan Network")}
                className="flex flex-col items-center gap-1.5 p-2 bg-[#1b2539] hover:bg-rose-950/20 hover:text-rose-400 rounded-xl transition-all cursor-pointer text-center group"
              >
                <div className="w-9 h-9 bg-cyan-500/10 rounded-full flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform">
                  <MapPin className="w-4 h-4" />
                </div>
                <span className="text-[9px] font-bold text-gray-400 block tracking-tight">Send Loc</span>
              </button>

              {/* Option 3: Truth or Dare Game */}
              <button
                type="button"
                onClick={() => {
                  const rand = TRUTH_DARES[Math.floor(Math.random() * TRUTH_DARES.length)];
                  sendSpecialMessage("[GAME]", rand);
                }}
                className="flex flex-col items-center gap-1.5 p-2 bg-[#1b2539] hover:bg-rose-950/20 hover:text-rose-400 rounded-xl transition-all cursor-pointer text-center group"
              >
                <div className="w-9 h-9 bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-400 group-hover:scale-105 transition-transform">
                  <Gamepad2 className="w-4 h-4" />
                </div>
                <span className="text-[9px] font-bold text-gray-400 block tracking-tight">Play Game</span>
              </button>

              {/* Option 4: Send 50 Sikka Gift */}
              <button
                type="button"
                onClick={() => {
                  if (coinBalance >= 50) {
                    setCoinBalance(prev => prev - 50);
                    sendSpecialMessage("[GIFT]", "Sent you a Golden Envelope with 50 Sikka!");
                  } else {
                    alert("⚠️ Low balance! Please recharge your Sikka coins first.");
                  }
                }}
                className="flex flex-col items-center gap-1.5 p-2 bg-[#1b2539] hover:bg-rose-950/20 hover:text-rose-400 rounded-xl transition-all cursor-pointer text-center group"
              >
                <div className="w-9 h-9 bg-yellow-500/10 rounded-full flex items-center justify-center text-yellow-400 group-hover:scale-105 transition-transform">
                  <Gift className="w-4 h-4" />
                </div>
                <span className="text-[9px] font-bold text-gray-400 block tracking-tight">Send Sikka</span>
              </button>
            </div>

            {/* Quick helper: Sizzling Icebreaker list */}
            <div className="bg-[#121824] p-2 rounded-xl flex items-center justify-between gap-1.5 text-[10px]">
              <span className="font-bold text-rose-400 font-mono tracking-wider shrink-0 uppercase">ICEBREAKER:</span>
              <p className="text-gray-400 truncate flex-1 italic">
                "{ICEBREAKERS[0]}"
              </p>
              <button
                type="button"
                onClick={() => {
                  const rand = ICEBREAKERS[Math.floor(Math.random() * ICEBREAKERS.length)];
                  setInputText(rand);
                  setShowPlusMenu(false);
                }}
                className="px-2.5 py-1 bg-rose-500 hover:bg-rose-600 text-white font-extrabold rounded-md cursor-pointer text-[9px] tracking-wide transition-colors shrink-0 uppercase"
              >
                Use Quick Chat
              </button>
            </div>
          </div>
        )}

        {/* Error message warnings (e.g., numeric restriction warning popup) */}
        {errorMessage && (
          <div role="alert" className="bg-rose-950/80 border border-rose-500/30 px-3.5 py-2 rounded-xl text-xs text-rose-200 animate-bounce font-sans leading-relaxed">
            {errorMessage}
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* Rounded Left Action button (Plus) */}
          <button 
            type="button"
            onClick={() => setShowPlusMenu(!showPlusMenu)}
            className={`w-10 h-10 bg-[#1b2536] hover:bg-[#253247] rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              showPlusMenu ? "text-rose-400 rotate-45 border border-rose-500/30" : "text-gray-300"
            }`}
            title="Toggle Ephemeral Menu"
          >
            <Plus className="w-5 h-5" />
          </button>

          {/* Input Text Form */}
          <form onSubmit={handleSendMessage} className="flex-1 flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  if (errorMessage) setErrorMessage("");
                }}
                placeholder="Paighaam likhain..."
                className="w-full h-10 pl-4 pr-11 bg-[#1a2333] border border-[#26344d] rounded-full text-sm text-gray-200 placeholder-gray-500 focus:outline-none focus:border-rose-500 transition-all font-sans"
              />
              {/* Premium camera option triggered beautifully */}
              <button
                type="button"
                onClick={() => setShowPremiumCameraModal(true)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-rose-400 hover:text-rose-300 p-1 cursor-pointer animate-pulse"
                title="Camera features (Premium)"
              >
                <Camera className="w-4.5 h-4.5 text-[#ff4c62]" />
              </button>
            </div>

            {/* Send gradient square button */}
            <button
              type="submit"
              disabled={!inputText.trim() || isEncrypting}
              className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md transition-all shrink-0 cursor-pointer ${
                inputText.trim() && !isEncrypting
                  ? "bg-gradient-to-tr from-[#ff6050] to-[#ff4260] shadow-rose-500/15 active:scale-95" 
                  : "bg-gray-800 text-gray-500 cursor-not-allowed"
              }`}
            >
              <Send className="w-4.5 h-4.5 stroke-[2.5px]" />
            </button>
          </form>
        </div>
      </div>

      {/* VIEW ONCE DIALOG MODAL SIMULATION */}
      {showViewOnceModal && (
        <div className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center p-6 z-55 animate-fade-in">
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
                <p className="text-sm font-semibold tracking-wide text-rose-200">Hello from {friendDisplayId}!</p>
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

      {/* PREMIUM CAMERA ACCESS COIN BALANCE MODAL (As requested) */}
      {showPremiumCameraModal && (
        <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 z-55 animate-fade-in">
          <div className="bg-[#121926] border border-rose-500/20 rounded-[32px] p-6 max-w-sm w-full text-center space-y-5 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 bg-gradient-to-bl from-[#ff4c62]/10 to-transparent rounded-bl-full pointer-events-none"></div>
            
            {/* Camera locked gold beacon */}
            <div className="w-16 h-16 bg-gradient-to-tr from-rose-500 to-orange-400 rounded-2xl flex items-center justify-center text-white mx-auto shadow-lg shadow-rose-500/20 relative animate-pulse">
              <Camera className="w-8 h-8" />
              <div className="absolute -bottom-1 -right-1 bg-yellow-400 text-slate-900 rounded-full p-1 border-2 border-[#121926]">
                <Lock className="w-3 h-3 fill-slate-900 stroke-[3px]" />
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-bold text-gray-100 font-display flex items-center justify-center gap-1.5">
                <Sparkles className="w-5 h-5 text-yellow-400 fill-yellow-400 animate-bounce" />
                <span>Premium Feature</span>
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed max-w-xs mx-auto">
                Tapping transmission sensors is locked. Please load your coin balance to enable ephemeral picture streams!
              </p>
            </div>

            {/* Simulated Coin Status Card */}
            <div className="bg-[#1a2333] border border-gray-800 rounded-2xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Coins className="w-5 h-5 text-yellow-400 animate-spin-slow" />
                <span className="text-xs font-bold text-gray-300">Your Coin Balance</span>
              </div>
              <span className="text-sm font-bold text-[#ff4c62] font-mono">{coinBalance} Coins</span>
            </div>

            {/* Actions for coin balance loading */}
            <div className="flex flex-col gap-2">
              <button
                onClick={() => {
                  setCoinBalance(prev => prev + 500);
                  alert("💰 Awesome! Loaded 500 Coins to your secure wallet balance.");
                }}
                className="w-full h-11 rounded-full bg-gradient-to-r from-yellow-500 to-orange-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 hover:opacity-95 shadow-md shadow-yellow-500/10 cursor-pointer"
              >
                <Coins className="w-4 h-4 text-slate-950 fill-slate-950" />
                <span>Load Coin Balance (+500 Sikka)</span>
              </button>
              
              <button
                onClick={() => setShowPremiumCameraModal(false)}
                className="w-full h-11 rounded-full bg-[#1b2536] hover:bg-[#253247] border border-gray-800 text-gray-400 hover:text-white font-bold text-xs cursor-pointer transition-colors"
              >
                Close Protocol
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DOCK OVERLAY DIALOG FOR DELETE ACTIONS */}
      {showDeleteOverlay && (
        <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 z-55 animate-fade-in">
          <div className="bg-[#121926] border border-gray-800 rounded-3xl p-6 max-w-sm w-full text-center space-y-5 shadow-2xl">
            <div className="w-12 h-12 bg-red-950/40 border border-red-900/40 text-red-400 rounded-full flex items-center justify-center mx-auto animate-bounce">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h4 className="text-base font-bold text-gray-100 font-display">
                {deleteActionType === "everyone" ? "Delete Conversation for Everyone?" : "Delete Chat for Me?"}
              </h4>
              <p className="text-xs text-gray-400 leading-relaxed">
                {deleteActionType === "everyone" 
                  ? "This will initiate a remote decryption wipe. The chat feed will disappear from both devices instantly."
                  : "This will clear your local scroll copy immediately. The match remains active."}
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteOverlay(false)}
                className="flex-1 h-11 rounded-xl bg-gray-800 text-gray-400 font-bold text-xs hover:bg-gray-700 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={executeDeleteAction}
                className="flex-1 h-11 rounded-xl bg-gradient-to-r from-red-600 to-rose-500 text-white font-bold text-xs hover:opacity-95 transition-all cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

