import { getChatApiUrl, resolveApiBaseUrl } from '../config';
import { getToken } from './apiClient';
import { ChatMessage } from '../types';

interface ChatRequest {
  messages: { sender: string; text: string }[];
  matchedName: string;
  matchedTags: string[];
}

function getSimulatedReply(lastText: string, matchedName = 'Aliza'): string {
  const lower = (lastText || '').toLowerCase().trim();
  const name = matchedName || 'Aliza';

  if (!lower) return `Hey, main ${name} — batao kya chal raha hai?`;
  if (/\b(hi|hello|hey|salam|assalam|helo)\b/.test(lower)) {
    return `Heyy! Main ${name} 😊 Tumhara din kaisa ja raha hai?`;
  }
  if (/kya\s*hal|kese\s*ho|kaisa\s*ho|kaise\s*ho|how\s*are/.test(lower)) {
    return 'Main theek hoon, shukriya! Tum sunao — aaj mood kaisa hai?';
  }
  if (/naam|name\b|kon\s*ho|who\s*are/.test(lower)) {
    return `Main ${name} hoon 😄 Tumhara naam kya hai?`;
  }
  if (/music|gaana|song/.test(lower)) {
    return 'Music sunna mera favourite hai 🎧 Tum konsa scene sunte ho?';
  }
  if (/movie|film|netflix|drama/.test(lower)) {
    return 'Movies / dramas mein interest same! Koi recent recommendation?';
  }
  if (/food|khana|biryani|pizza|chai|coffee/.test(lower)) {
    return 'Ab hunger lag gayi 😂 Tumhara comfort food kya hai?';
  }
  if (/joke|funny|haha|lol|😂|😄/.test(lower)) {
    return 'Hahaha bilkul 😂 Aur sunao, mood light kar diya.';
  }
  if (/bye|allah\s*hafiz|good\s*night|gn\b/.test(lower)) {
    return 'Theek hai, milte hain phir 👋 Take care!';
  }
  if (/\?/.test(lower)) {
    return 'Achha sawal — mere khayal se depend karta hai. Tumhara take kya hai?';
  }
  if (lower.length < 18) {
    return `Hmm samajh gayi — thoda aur batao, interested hoon.`;
  }
  return `Sahi baat — "${lastText.trim().slice(0, 40)}${lastText.trim().length > 40 ? '…' : ''}" pe agree. Aur kya chal raha?`;
}

export async function fetchChatReply(
  messages: ChatMessage[],
  matchedName: string,
  matchedTags: string[],
): Promise<string> {
  const body: ChatRequest = {
    messages: messages.map((m) => ({ sender: m.sender, text: m.text })),
    matchedName,
    matchedTags,
  };
  const fallback = () => getSimulatedReply(messages[messages.length - 1]?.text || '', matchedName);

  try {
    await resolveApiBaseUrl();
    const token = await getToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(getChatApiUrl(), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!response.ok) throw new Error('API error');
    const data = await response.json();
    const text = typeof data.text === 'string' ? data.text.trim() : '';
    if (!text || /as an ai|i'm an ai|language model/i.test(text)) return fallback();
    return text;
  } catch {
    await new Promise((r) => setTimeout(r, 700 + Math.floor(Math.random() * 500)));
    return fallback();
  }
}
