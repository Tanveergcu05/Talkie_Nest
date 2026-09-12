import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';
import type { PersonaStyle } from '../data/personas.js';

export type AiReplyPersona = {
  name?: string;
  gender?: string;
  interests?: string[];
  style?: PersonaStyle | string;
  cityHint?: string;
};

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

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Prefer a line that was not used in the last few bot messages. */
function pickFresh(options: string[], recentBot: string[]): string {
  const recent = new Set(recentBot.map((t) => t.trim().toLowerCase()).filter(Boolean));
  const fresh = options.filter((o) => !recent.has(o.trim().toLowerCase()));
  const pool = fresh.length ? fresh : options;
  return pick(pool);
}

function isFemale(gender?: string): boolean {
  return (gender || '').toLowerCase() === 'female';
}

function styleFlavor(style: string | undefined, female: boolean): string {
  switch (style) {
    case 'soft':
      return female ? 'soft aur sweet' : 'soft aur polite';
    case 'funny':
      return 'thoda funny / teasing';
    case 'sporty':
      return 'sporty aur energetic';
    case 'curious':
      return 'curious — sawal poochti/poochta';
    case 'chill':
    default:
      return 'chill WhatsApp vibe';
  }
}

function recentBotTexts(messages: { sender: string; text: string }[]): string[] {
  return messages
    .filter((m) => m.sender !== 'user')
    .slice(-6)
    .map((m) => m.text || '');
}

/** Persona-aware simulated replies (free — no Gemini). Avoids repeating last replies. */
export function simulateCompanionReply(
  text: string,
  persona: AiReplyPersona,
  recentBot: string[] = [],
): string {
  const lower = (text || '').toLowerCase().trim();
  const name = (persona.name || 'me').trim();
  const female = isFemale(persona.gender);
  const tags = (persona.interests?.length ? persona.interests : ['Music', 'Travel']).slice(0, 3);
  const tag = tags[0] || 'Music';
  const city = persona.cityHint;
  const flavor = styleFlavor(persona.style, female);
  const snip = text.trim().slice(0, 28);

  const greetings = [
    `Heyy! Main ${name} 😊 Tumhara din kaisa ja raha hai?`,
    `Salam! ${name} this side — kya scene hai?`,
    `Hey! Main ${name} — ${flavor}. Sunao tum?`,
    `Hi ${name} here 👋 Free ho baat karne ke liye?`,
    `Assalam o alaikum! Main ${name}. Mood kaisa hai aaj?`,
  ];

  if (!lower) return pickFresh(greetings, recentBot);

  if (/\b(hi|hello|hey|salam|assalam|helo|hola)\b/.test(lower)) {
    return pickFresh(greetings, recentBot);
  }
  if (
    /\b(bot|chatbot|ai|artificial|robot|companion)\b/.test(lower)
    || /real (person|human)|asli (insan|banda|larki|ladki)/i.test(lower)
  ) {
    return pickFresh([
      `Haan — main TalkieNest companion hoon jab koi real peer wait nahi kar raha. Phir bhi baat karte hain 😊`,
      `I'm a TalkieNest companion, not a person on the other side. Still down to chat though!`,
      `Sahi sawal — companion hoon, secretly-human stranger nahi. Chalo phir ${tag} pe baat?`,
    ], recentBot);
  }
  if (/kya\s*hal|kese\s*ho|kaisa\s*ho|kaise\s*ho|how\s*are/.test(lower)) {
    return pickFresh([
      'Main theek hoon, shukriya! Tum sunao — aaj mood kaisa hai?',
      'All good yahan 😄 Tum batao, busy ho ya free?',
      'Bas chill — tumhara din kaisa guzra?',
      female
        ? 'Main bilkul theek! Tum batao kya chal raha hai life mein?'
        : 'Main theek — tum sunao, koi plan aaj?',
    ], recentBot);
  }
  if (/naam|name\b|kon\s*ho|who\s*are/.test(lower)) {
    return pickFresh([
      `Main ${name} hoon 😄 Tumhara naam kya hai?`,
      `${name} — aur tum? Thoda intro do 😊`,
      `Log mujhe ${name} kehte hain. Tum?`,
    ], recentBot);
  }
  if (/age|umar|kitne\s*saal/.test(lower)) {
    return pickFresh([
      'Haha seedha sawal 😅 Pehle thodi baat karte hain — tum kahan se ho?',
      'Umar baad mein 🙈 Pehle hobbies batao?',
      'Classic sawal 😂 Pehle city / vibe batao?',
    ], recentBot);
  }
  if (/kahan|where|city|lahore|karachi|islamabad|multan|peshawar/.test(lower)) {
    if (city) {
      return pickFresh([
        `Main mostly ${city} side hi — tum kahan se ho?`,
        `${city} vibe 😄 Tumhara city konsa hai?`,
        `Yahan ${city} ke around — tum kis city se?`,
      ], recentBot);
    }
    return pickFresh([
      'Interesting! Main bhi idhar udhar — tumhe yahan kya pasand aaya?',
      'City baad mein 😄 Pehle batao tum weekend pe kya karte ho?',
    ], recentBot);
  }
  if (/music|gaana|song|spotify/.test(lower)) {
    return pickFresh([
      `${tag} sunna mera favourite hai 🎧 Tum konsa scene sunte ho?`,
      'Playlist mood pe depend karti hai 😂 Tumhare go-to songs?',
      'Same! Abhi kya chal raha hai earphones mein?',
      'Music pe vibe match 🔥 Favourite singer?',
    ], recentBot);
  }
  if (/movie|film|netflix|drama/.test(lower)) {
    return pickFresh([
      'Movies / dramas mein interest same! Koi recent recommendation?',
      'Weekend pe kuch chill dekhna hai — tum kya suggest karoge?',
      'Netflix / YouTube — tum zyada kya dekhte ho?',
      'Drama scene strong hai yahan 😄 Last kya dekha?',
    ], recentBot);
  }
  if (/food|khana|biryani|pizza|chai|coffee/.test(lower)) {
    return pickFresh([
      'Ab hunger lag gayi 😂 Tumhara comfort food kya hai?',
      'Chai + baatein best combo ☕ Tum coffee ya chai?',
      'Food talk dangerous hai 😅 Favourite dish?',
      'Biryani vs pizza — tum kis side ho?',
    ], recentBot);
  }
  if (/game|gaming|pubg|freefire|football|cricket|gym|fitness/.test(lower)) {
    return pickFresh(
      female
        ? [
          'Games / sports wala vibe! Tum zyada khelte ho ya dekhte ho?',
          'Nice — main thoda active rehti hoon. Tumhara favourite kya hai?',
          'Gym / outdoor? Tum kya prefer karte ho?',
        ]
        : [
          'Bilkul! Main bhi cricket / gym scene mein rehta hoon. Tum?',
          'Games wala vibe 🔥 Tum zyada khelte ho ya dekhte ho?',
          'Sports baat achi lagti hai — favourite team / game?',
        ],
      recentBot,
    );
  }
  if (/love|crush|relationship|shadi|dating/.test(lower)) {
    return pickFresh([
      'Hmm deep topic 🙈 Pehle chill baat — hobbies batao?',
      'Aise topics baad mein 😅 Pehle normal scene — free time mein kya?',
      'Pehle dosti wali baat 😄 Tumhe yahan kya pasand aaya?',
    ], recentBot);
  }
  if (/joke|funny|hasna|haha|lol|😂|😄/.test(lower)) {
    return pickFresh([
      'Hahaha bilkul 😂 Aur sunao, mood light kar diya.',
      'Haha same 😄 Ab serious baat ya aur jokes?',
      '😂😂 mood on — next batao kya chal raha?',
    ], recentBot);
  }
  if (/ok|okay|acha|theek|hmm|han|haan|yes|yeah|hn\b/.test(lower) && lower.length < 14) {
    return pickFresh([
      'Hmm batao aur — aaj ka plan kya hai?',
      'Ok ok — sunao next, bored nahi hona 😄',
      'Han han — thoda detail do na?',
      'Theek — ab interesting baat sunao!',
    ], recentBot);
  }
  if (/bye|allah\s*hafiz|khuda|good\s*night|gn\b|tc\b/.test(lower)) {
    return pickFresh([
      'Theek hai, milte hain phir 👋 Take care!',
      'Ok bye — baat achi lagi. Take care!',
      'Allah hafiz — phir baat karte hain 🌙',
    ], recentBot);
  }
  if (/\?/.test(lower)) {
    return pickFresh([
      'Achha sawal — mere khayal se depend karta hai. Tumhara take kya hai?',
      'Hmm sochna padega 😅 Tum pehle apna side batao?',
      'Interesting q — main yeh sochta/sochti hoon ke try karna chahiye. Tum?',
      `"${snip}${text.trim().length > 28 ? '…' : ''}" — mera short answer: haan possible. Tumhara?`,
    ], recentBot);
  }
  if (lower.length < 20) {
    return pickFresh([
      `Hmm "${snip}" — thoda aur batao, interested hoon sunne mein.`,
      'Short msg 😄 Detail do na, sunna hai.',
      'Ok got it — agay kya scene hai?',
      'Thoda expand karo is baat ko 👀',
    ], recentBot);
  }

  const openers = [
    `Sahi kaha — "${text.trim().slice(0, 36)}${text.trim().length > 36 ? '…' : ''}" pe agree. Aur?`,
    female
      ? 'Interesting point. Main bhi aisa sochti hoon kabhi. Tum detail mein batao?'
      : 'Interesting point. Main bhi aisa sochta hoon kabhi. Tum detail mein batao?',
    'Haha got it. Sunao next — aaj kya special kiya?',
    female
      ? 'Samajh gayi. Isse related tumhara favourite part kya hai?'
      : 'Samajh gaya. Isse related tumhara favourite part kya hai?',
    tags.length
      ? `${tags[0]} wali baat pe vibe same 😄 Tum aur kya try karte ho?`
      : 'Achha laga sun ke. Agay batao?',
    `Yeh point "${snip}${text.trim().length > 28 ? '…' : ''}" pe main bhi almost same feel. Aur kya?`,
    'Nice — is topic pe thodi deep baat karein? Tumhara favourite part?',
  ];
  return pickFresh(openers, recentBot);
}

export function buildCompanionSystemInstruction(persona: AiReplyPersona): string {
  const name = (persona.name || 'Alex').trim();
  const female = isFemale(persona.gender);
  const tags = (persona.interests?.length ? persona.interests : ['Music', 'Travel']).slice(0, 5);
  return [
    `You are ${name}, a TalkieNest companion chatting one-to-one when no real peer is waiting.`,
    `You are a simulated chat partner, not a secretly-human stranger.`,
    `If asked whether you are AI, a bot, or a real person, say you are a TalkieNest companion. Do not deny being a companion.`,
    `Stay in character as ${name} (${female ? 'a girl' : 'a boy'}). Vibe: ${styleFlavor(persona.style, female)}.`,
    `Interests: ${tags.join(', ')}.${persona.cityHint ? ` Around ${persona.cityHint}.` : ''}`,
    `Reply ONLY to the latest user message, using prior chat for context.`,
    `Style: casual bilingual Roman Urdu + English mix like WhatsApp friends.`,
    `Keep replies short (1–2 sentences, under 35 words). Ask a light follow-up sometimes.`,
    `Never repeat the same reply wording you already used in this chat.`,
    `No markdown, no lists, no TalkieNest system internals, no TN- IDs.`,
    `React specifically to what they said — do not give generic filler.`,
  ].join(' ');
}

function looksLikeGenericLlmDisclaimer(text: string): boolean {
  return /as a language model|i'?m (google'?s? )?(gemini|chatgpt)|openai/i.test(text);
}

export async function generateAiReply(
  messages: { sender: string; text: string }[],
  matchedName: string,
  matchedTags: string[],
  persona?: AiReplyPersona,
): Promise<string> {
  const lastText = messages[messages.length - 1]?.text || '';
  const name = (persona?.name || matchedName || 'Alex').trim();
  const tags = (persona?.interests?.length
    ? persona.interests
    : (matchedTags?.length ? matchedTags : ['Music', 'Travel'])
  ).slice(0, 5);
  const personaCtx: AiReplyPersona = {
    name,
    gender: persona?.gender,
    interests: tags,
    style: persona?.style || 'chill',
    cityHint: persona?.cityHint,
  };
  const recentBot = recentBotTexts(messages);

  // Personas + sim is the free default. Gemini only if a key is configured.
  const client = getGeminiClient();
  if (!client) {
    await new Promise((r) => setTimeout(r, 700 + Math.floor(Math.random() * 900)));
    return simulateCompanionReply(lastText, personaCtx, recentBot);
  }

  try {
    const systemInstruction = buildCompanionSystemInstruction(personaCtx);

    const formattedHistory = messages
      .slice(-12)
      .map((m) => `${m.sender === 'user' ? 'Them' : name}: ${m.text}`)
      .join('\n');

    const response = await client.models.generateContent({
      model: 'gemini-2.0-flash',
      contents:
        `Chat so far:\n${formattedHistory}\n\n`
        + `Their latest message: "${lastText}"\n`
        + `Write ${name}'s next chat reply only (must be different from earlier replies):`,
      config: { systemInstruction, temperature: 1.0 },
    });

    const text = response.text?.trim() || '';
    if (!text || looksLikeGenericLlmDisclaimer(text)) {
      return simulateCompanionReply(lastText, personaCtx, recentBot);
    }
    if (recentBot.some((r) => r.trim().toLowerCase() === text.toLowerCase())) {
      return simulateCompanionReply(lastText, personaCtx, recentBot);
    }
    return text.replace(/^["']|["']$/g, '').slice(0, 280);
  } catch (err) {
    logger.warn({ err }, 'Gemini API error — using simulated reply');
    return simulateCompanionReply(lastText, personaCtx, recentBot);
  }
}
