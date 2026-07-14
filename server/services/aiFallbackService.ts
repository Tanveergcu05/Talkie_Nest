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

const FALLBACK_RESPONSES = [
  "Sahi baat hai! It's so cool here.",
  'That sounds amazing! What are your thoughts on this?',
  'Haha, totally agree with you on that.',
  'Chalo let us test this security. Ephemeral protocols are awesome!',
  'Mujhe toh lagta hai yeh best space hai safe talk ke liye.',
];

function simulatedReply(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('suna hai') || lower.includes('signals') || lower.includes('save')) {
    return 'Bilkul! 90 seconds and poof. Ghost identity forever.';
  }
  if (lower.includes('safe') || lower.includes('skip') || lower.includes('agree')) {
    return "Let's agree and lock the connection to move to the safe zone!";
  }
  if (lower.includes('hello') || lower.includes('hi')) {
    return "Hey there! Happy matching. What's up?";
  }
  return FALLBACK_RESPONSES[Math.floor(Math.random() * FALLBACK_RESPONSES.length)];
}

export async function generateAiReply(
  messages: { sender: string; text: string }[],
  matchedName: string,
  matchedTags: string[],
): Promise<string> {
  const client = getGeminiClient();
  const lastText = messages[messages.length - 1]?.text || '';

  if (!client) {
    await new Promise((r) => setTimeout(r, 800));
    return simulatedReply(lastText);
  }

  try {
    const systemInstruction = `You are a real human on TalkieNest ephemeral chat app. Pseudonym: "${matchedName}". Interests: ${matchedTags.join(', ')}. Speak naturally, bilingual Roman Urdu/English mix, max 25 words, never mention being AI.`;

    const formattedHistory = messages
      .map((m) => `${m.sender === 'user' ? 'User' : 'You'}: ${m.text}`)
      .join('\n');

    const response = await client.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: `Chat history:\n${formattedHistory}\n\nYour reply as ${matchedName}:`,
      config: { systemInstruction, temperature: 0.85 },
    });

    return response.text?.trim() || simulatedReply(lastText);
  } catch (err) {
    logger.warn({ err }, 'Gemini API error — using simulated reply');
    return simulatedReply(lastText);
  }
}
