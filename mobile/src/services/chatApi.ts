import { getChatApiUrl, resolveApiBaseUrl } from '../config';
import { getToken } from './apiClient';
import { ChatMessage } from '../types';

interface ChatRequest {
  messages: { sender: string; text: string }[];
  matchedName: string;
  matchedTags: string[];
  matchedGender?: string;
  matchedStyle?: string;
  matchedCity?: string;
}

function isFemale(gender?: string): boolean {
  return (gender || '').toLowerCase() === 'female';
}

function pick(options: string[]): string {
  return options[Math.floor(Math.random() * options.length)];
}

function pickFresh(options: string[], recentBot: string[]): string {
  const recent = new Set(recentBot.map((t) => t.trim().toLowerCase()).filter(Boolean));
  const fresh = options.filter((o) => !recent.has(o.trim().toLowerCase()));
  return pick(fresh.length ? fresh : options);
}

/** Local free fallback when /api/chat/respond is unavailable. */
function getSimulatedReply(
  lastText: string,
  matchedName = 'Ayesha',
  matchedGender?: string,
  recentBot: string[] = [],
): string {
  const lower = (lastText || '').toLowerCase().trim();
  const name = matchedName || 'Ayesha';
  const female = isFemale(matchedGender);
  const snip = lastText.trim().slice(0, 28);

  const greetings = [
    `Heyy! Main ${name} 😊 Tumhara din kaisa ja raha hai?`,
    `Salam! ${name} this side — kya scene hai?`,
    `Hey! Main ${name} 👋 Free ho baat ke liye?`,
    `Hi — main ${name}. Mood kaisa hai aaj?`,
  ];

  if (!lower) return pickFresh(greetings, recentBot);
  if (/\b(hi|hello|hey|salam|assalam|helo)\b/.test(lower)) {
    return pickFresh(greetings, recentBot);
  }
  if (/kya\s*hal|kese\s*ho|kaisa\s*ho|kaise\s*ho|how\s*are/.test(lower)) {
    return pickFresh([
      'Main theek hoon, shukriya! Tum sunao — aaj mood kaisa hai?',
      'All good yahan 😄 Tum batao, busy ho ya free?',
      'Bas chill — tumhara din kaisa guzra?',
    ], recentBot);
  }
  if (/naam|name\b|kon\s*ho|who\s*are/.test(lower)) {
    return pickFresh([
      `Main ${name} hoon 😄 Tumhara naam kya hai?`,
      `${name} — aur tum? Thoda intro do 😊`,
      `Mujhe ${name} kehte hain. Tum?`,
    ], recentBot);
  }
  if (/music|gaana|song/.test(lower)) {
    return pickFresh([
      'Music sunna mera favourite hai 🎧 Tum konsa scene sunte ho?',
      'Playlist mood pe depend karti hai 😂 Go-to songs?',
      'Same vibe 🔥 Favourite singer / genre?',
    ], recentBot);
  }
  if (/movie|film|netflix|drama/.test(lower)) {
    return pickFresh([
      'Movies / dramas mein interest same! Koi recent recommendation?',
      'Weekend pe kuch chill dekhna hai — tum kya suggest karoge?',
      'Last kya dekha? Recommend karo 👀',
    ], recentBot);
  }
  if (/food|khana|biryani|pizza|chai|coffee/.test(lower)) {
    return pickFresh([
      'Ab hunger lag gayi 😂 Tumhara comfort food kya hai?',
      'Chai + baatein best ☕ Tum coffee ya chai?',
      'Biryani vs pizza — tum kis side?',
    ], recentBot);
  }
  if (/game|gaming|cricket|gym|football/.test(lower)) {
    return pickFresh(
      female
        ? [
          'Nice — sports / games vibe! Tum zyada khelte ho ya dekhte ho?',
          'Main thoda active rehti hoon. Tumhara favourite?',
          'Gym / outdoor? Kya prefer karte ho?',
        ]
        : [
          'Bilkul! Main bhi cricket / gym scene mein. Tumhara favourite?',
          'Games wala vibe 🔥 Zyada khelte ho ya dekhte ho?',
          'Sports baat achi — favourite game?',
        ],
      recentBot,
    );
  }
  if (/joke|funny|haha|lol|😂|😄/.test(lower)) {
    return pickFresh([
      'Hahaha bilkul 😂 Aur sunao, mood light kar diya.',
      'Haha same 😄 Ab serious baat ya aur jokes?',
      '😂 mood on — next kya chal raha?',
    ], recentBot);
  }
  if (/ok|okay|acha|theek|hmm|han|haan|yes|yeah|hn\b/.test(lower) && lower.length < 14) {
    return pickFresh([
      'Hmm batao aur — aaj ka plan kya hai?',
      'Ok ok — sunao next 😄',
      'Han — thoda detail do na?',
    ], recentBot);
  }
  if (/bye|allah\s*hafiz|good\s*night|gn\b/.test(lower)) {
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
      `Interesting — "${snip}${lastText.trim().length > 28 ? '…' : ''}" pe mera take soft haan. Tumhara?`,
    ], recentBot);
  }
  if (lower.length < 18) {
    return pickFresh([
      female
        ? 'Hmm samajh gayi — thoda aur batao, interested hoon.'
        : 'Hmm samajh gaya — thoda aur batao, interested hoon.',
      'Short msg 😄 Detail do na.',
      'Ok — agay kya scene hai?',
    ], recentBot);
  }
  return pickFresh([
    `Sahi baat — "${lastText.trim().slice(0, 40)}${lastText.trim().length > 40 ? '…' : ''}" pe agree. Aur kya chal raha?`,
    'Interesting — is pe thodi aur baat karein? Favourite part kya hai?',
    female
      ? 'Samajh gayi. Tum is topic pe aur kya sochte ho?'
      : 'Samajh gaya. Tum is topic pe aur kya sochte ho?',
    'Nice point. Next batao — aaj kya special kiya?',
  ], recentBot);
}

export async function fetchChatReply(
  messages: ChatMessage[],
  matchedName: string,
  matchedTags: string[],
  matchedGender?: string,
): Promise<string> {
  const body: ChatRequest = {
    messages: messages.map((m) => ({ sender: m.sender, text: m.text })),
    matchedName,
    matchedTags,
    matchedGender,
  };
  const recentBot = messages
    .filter((m) => m.sender === 'matched')
    .slice(-6)
    .map((m) => m.text || '');
  const fallback = () => getSimulatedReply(
    messages[messages.length - 1]?.text || '',
    matchedName,
    matchedGender,
    recentBot,
  );

  try {
    await resolveApiBaseUrl();
    const token = await getToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    try {
      const response = await fetch(getChatApiUrl(), {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });

      if (!response.ok) throw new Error('API error');
      const raw = await response.text();
      let data: { text?: unknown } = {};
      if (raw.trim()) {
        try {
          data = JSON.parse(raw) as { text?: unknown };
        } catch {
          return fallback();
        }
      }
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      if (!text || /as an ai|i'm an ai|language model/i.test(text)) return fallback();
      if (recentBot.some((r) => r.trim().toLowerCase() === text.toLowerCase())) {
        return fallback();
      }
      return text;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    await new Promise((r) => setTimeout(r, 700 + Math.floor(Math.random() * 500)));
    return fallback();
  }
}
