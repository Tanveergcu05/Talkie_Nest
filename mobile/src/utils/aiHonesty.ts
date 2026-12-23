// server/utils/aiHonesty.ts and mobile/src/utils/aiHonesty.ts are identical copies: change both (a test compares them).

/** "Are you a bot / real?" in English and Roman Urdu. */
export function asksIfHuman(text: string): boolean {
  const t = text.toLowerCase();
  if (/\b(chat\s*bot|chatgpt|gemini|robot|bots?|a\.?i\.?|artificial)\b/.test(t)) return true;
  return /\b(human|insan|insaan|real|asli)\b/.test(t)
    && /\?|\b(you|u|tum|aap|ap|ho|hain|hai|kya|kia)\b/.test(t);
}

export const AI_DISCLOSURES = [
  'Main TalkieNest ka AI chat partner hoon, asli insaan nahi 🙂 Phir bhi baat karte hain?',
  'Sach batau? Main AI hoon, insaan nahi. Asli logon ke liye naya match search kar sakte ho 😊',
];
