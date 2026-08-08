import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';

let aiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  if (!aiClient && env.geminiApiKey) {
    aiClient = new GoogleGenAI({
      apiKey: env.geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'talkienest-server' } },
    });
  }
  return aiClient;
}

/** Contextual human-like fallbacks when Gemini is unavailable. */
function simulatedReply(text: string, matchedName: string): string {
  const lower = (text || '').toLowerCase().trim();
  const name = matchedName || 'me';

  if (!lower) return `Hey, main ${name} — batao kya chal raha hai?`;

  if (/\b(hi|hello|hey|salam|assalam|helo|hola)\b/.test(lower)) {
    return `Heyy! Main ${name} 😊 Tumhara din kaisa ja raha hai?`;
  }
  if (/kya\s*hal|kese\s*ho|kaisa\s*ho|kaise\s*ho|how\s*are/.test(lower)) {
    return 'Main theek hoon, shukriya! Tum sunao — aaj mood kaisa hai?';
  }
  if (/naam|name\b|kon\s*ho|who\s*are/.test(lower)) {
    return `Main ${name} hoon 😄 Tumhara naam / Talkie ID kya hai?`;
  }
  if (/age|umar|kitne\s*saal/.test(lower)) {
    return 'Haha seedha sawal 😅 Pehle thodi baat karte hain — tum kahan se ho?';
  }
  if (/kahan|where|city|lahore|karachi|islamabad/.test(lower)) {
    return 'Interesting! Main bhi idhar udhar hi — tumhe yahan kya pasand aaya?';
  }
  if (/music|gaana|song|spotify/.test(lower)) {
    return 'Music sunna mera favourite hai 🎧 Tum konsa scene sunte ho?';
  }
  if (/movie|film|netflix|drama/.test(lower)) {
    return 'Movies / dramas mein interest same! Koi recent recommendation?';
  }
  if (/food|khana|biryani|pizza|chai|coffee/.test(lower)) {
    return 'Ab hunger lag gayi 😂 Tumhara comfort food kya hai?';
  }
  if (/game|gaming|pubg|freefire|football|cricket/.test(lower)) {
    return 'Games wala vibe! Tum zyada khelte ho ya dekhte ho?';
  }
  if (/love|crush|relationship|shadi|dating/.test(lower)) {
    return 'Hmm deep topic 🙈 Pehle chill baat — hobbies batao?';
  }
  if (/joke|funny|hasna|haha|lol|😂|😄/.test(lower)) {
    return 'Hahaha bilkul 😂 Aur sunao, mood light kar diya.';
  }
  if (/ok|okay|acha|theek|hmm|han|haan|yes|yeah/.test(lower) && lower.length < 12) {
    return 'Hmm batao aur — aaj ka plan kya hai?';
  }
  if (/bye|allah\s*hafiz|khuda|good\s*night|gn\b|tc\b/.test(lower)) {
    return 'Theek hai, milte hain phir 👋 Take care!';
  }
  if (/\?/.test(lower)) {
    return 'Achha sawal — mere khayal se depend karta hai. Tumhara take kya hai?';
  }
  if (lower.length < 20) {
    return `Hmm "${text.trim().slice(0, 40)}" — thoda aur batao, interested hoon sunne mein.`;
  }

  const openers = [
    `Sahi kaha — "${text.trim().slice(0, 36)}${text.trim().length > 36 ? '…' : ''}" pe agree. Aur?`,
    'Interesting point. Main bhi aisa sochta/sochti hoon kabhi. Tum detail mein batao?',
    'Haha got it. Sunao next — aaj kya special kiya?',
    'Samajh gayi/gaya. Isse related tumhara favourite part kya hai?',
  ];
  return openers[Math.floor(Math.random() * openers.length)];
}

export async function generateAiReply(
  messages: { sender: string; text: string }[],
  matchedName: string,
  matchedTags: string[],
): Promise<string> {
  const client = getGeminiClient();
  const lastText = messages[messages.length - 1]?.text || '';
  const name = (matchedName || 'Alex').trim();
  const tags = (matchedTags?.length ? matchedTags : ['Music', 'Travel']).slice(0, 5).join(', ');

  if (!client) {
    await new Promise((r) => setTimeout(r, 600 + Math.floor(Math.random() * 700)));
    return simulatedReply(lastText, name);
  }

  try {
    const systemInstruction = [
      `You are ${name}, a real young adult chatting one-to-one on TalkieNest.`,
      `You are NOT an AI, assistant, bot, or chatbot — never hint that you are artificial.`,
      `Gender and vibe should match a natural human named ${name}. Interests: ${tags}.`,
      `Reply ONLY to the latest user message, using prior chat for context.`,
      `Style: casual bilingual Roman Urdu + English mix like WhatsApp friends.`,
      `Keep replies short (1–2 sentences, under 35 words). Ask a light follow-up sometimes.`,
      `No markdown, no lists, no "As an AI", no TalkieNest system talk, no TN- IDs.`,
      `React specifically to what they said — do not give generic filler.`,
    ].join(' ');

    const formattedHistory = messages
      .slice(-12)
      .map((m) => `${m.sender === 'user' ? 'Them' : name}: ${m.text}`)
      .join('\n');

    const response = await client.models.generateContent({
      model: 'gemini-2.0-flash',
      contents:
        `Chat so far:\n${formattedHistory}\n\n`
        + `Their latest message: "${lastText}"\n`
        + `Write ${name}'s next chat reply only:`,
      config: { systemInstruction, temperature: 0.9 },
    });

    const text = response.text?.trim() || '';
    if (!text || /as an ai|i'm an ai|language model|artificial/i.test(text)) {
      return simulatedReply(lastText, name);
    }
    return text.replace(/^["']|["']$/g, '').slice(0, 280);
  } catch (err) {
    logger.warn({ err }, 'Gemini API error — using simulated reply');
    return simulatedReply(lastText, name);
  }
}
