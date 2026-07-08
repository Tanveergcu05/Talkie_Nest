import { getChatApiUrl, resolveApiBaseUrl } from '../config';
import { ChatMessage } from '../types';

interface ChatRequest {
  messages: { sender: string; text: string }[];
  matchedName: string;
  matchedTags: string[];
}

const FALLBACK_RESPONSES = [
  'Sahi baat hai! It\'s so cool here.',
  'That sounds amazing! What are your thoughts on this?',
  'Haha, totally agree with you on that.',
  'Chalo let\'s test this security. Ephemeral protocols are awesome!',
  'Mujhe toh lagta hai yeh best space hai safe talk ke liye.',
];

function getSimulatedReply(lastText: string): string {
  const lower = lastText.toLowerCase();
  if (lower.includes('suna hai') || lower.includes('signals') || lower.includes('save')) {
    return 'Bilkul! 90 seconds and poof. Ghost identity forever.';
  }
  if (lower.includes('safe') || lower.includes('skip') || lower.includes('agree')) {
    return 'Let\'s agree and lock the connection to move to the safe zone! Click on Agree to Continue!';
  }
  if (lower.includes('hello') || lower.includes('hi') || lower.includes('helo')) {
    return 'Hey there! Happy matching. What\'s up?';
  }
  if (lower.includes('kya hal') || lower.includes('kese ho') || lower.includes('kaisa')) {
    return 'Main bilkul thik! Aap sunao, TalkieNest pe pehli baar?';
  }
  return FALLBACK_RESPONSES[Math.floor(Math.random() * FALLBACK_RESPONSES.length)];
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

  try {
    await resolveApiBaseUrl();
    const response = await fetch(getChatApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) throw new Error('API error');
    const data = await response.json();
    return data.text || getSimulatedReply(messages[messages.length - 1]?.text || '');
  } catch {
    await new Promise((r) => setTimeout(r, 800));
    return getSimulatedReply(messages[messages.length - 1]?.text || '');
  }
}
