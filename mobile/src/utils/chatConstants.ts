export { looksLikePhoneNumber } from './contactFilter';

export const TRUTH_DARES = [
  'Truth: What is the most embarrassing nickname you have ever had?',
  'Dare: Send your favorite song\'s lyrics right now!',
  'Truth: If you could disappear and start a new identity, what would your name be?',
  'Dare: Tell a joke that always makes your friends laugh!',
  'Truth: What is your secret green-flag in a companion?',
];

/** Gifts and games are texts with a mark in front. Lists and quotes show an icon in its place. */
export function readableText(text: string): string {
  return text.replace(/^\[GIFT\]\s*/, '🎁 ').replace(/^\[GAME\]\s*/, '🎲 ');
}

const OPENERS = [
  'Hi! How is your day going?',
  'Chai or coffee?',
  'What was the last movie you really liked?',
];

/** First messages to pick from, starting with what both people like. */
export function chatOpeners(mine: string[] = [], theirs: string[] = []): string[] {
  const shared = mine.filter((interest) => theirs.includes(interest)).slice(0, 2);
  return [...shared.map((interest) => `We both like ${interest}! What got you into it?`), ...OPENERS].slice(0, 3);
}

export const INTEREST_OPTIONS = [
  'Travel', 'Coffee', 'Music', 'Gaming', 'Art', 'Fitness',
  'Movies', 'Food', 'Tech', 'Books', 'Sports', 'Photography',
  'Cooking', 'Yoga', 'Dancing', 'Fashion', 'Anime', 'Podcasts',
  'Hiking', 'Camping', 'Cycling', 'Swimming', 'Running', 'Meditation',
  'Poetry', 'Writing', 'Gardening', 'Pets', 'Dogs', 'Cats',
  'Cars', 'Motorcycles', 'Basketball', 'Football', 'Cricket', 'Tennis',
  'Chess', 'Board Games', 'Comedy', 'K-Pop', 'Hip Hop', 'Rock Music',
  'Jazz', 'Painting', 'Drawing', 'Makeup', 'Skincare', 'Startups',
  'AI', 'Coding', 'Languages', 'History', 'Science', 'Astronomy',
  'Nature', 'Beach', 'Nightlife', 'Baking', 'Tea', 'Wine',
  'Vegan', 'Netflix', 'Marvel', 'Horror', 'Thriller', 'Romance',
  'Spirituality', 'Philosophy', 'Volunteering', 'Guitar', 'Singing',
  'DJing', 'Street Food', 'Streetwear', 'Sneakers', 'Memes', 'TikTok',
];

export const MAX_INTEREST_SELECTIONS = 5;

export const HASHTAGS = ['#EphemeralChat', '#GhostMode', '#SafeZone', '#TalkieNest'];

/** Prefer createdAt (ISO/ms); fall back to id only when both sides lack a parseable time. */
export function compareChatMessagesByTime(
  a: { id: string; createdAt?: string },
  b: { id: string; createdAt?: string },
): number {
  const ta = a.createdAt ? Date.parse(a.createdAt) : NaN;
  const tb = b.createdAt ? Date.parse(b.createdAt) : NaN;
  const aOk = Number.isFinite(ta);
  const bOk = Number.isFinite(tb);
  if (aOk && bOk) return ta - tb;
  if (aOk) return -1;
  if (bOk) return 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** A notice from the app inside a chat. It carries its time, so it keeps its place when the chat is reopened. */
export function systemNotice(text: string): import('../types').ChatMessage {
  const now = new Date();
  return {
    id: `msg-sys-${now.getTime()}`,
    sender: 'system',
    text,
    timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    createdAt: now.toISOString(),
  };
}

const SAFE_ZONE_MARKERS = ['safe zone', 'agreed to keep chatting', 'timer paused'];

export function isSafeZoneNotice(text: string): boolean {
  const lower = text.toLowerCase();
  return SAFE_ZONE_MARKERS.some((m) => lower.includes(m));
}

/** Keep at most one Safe Zone system notice in a message list. */
export function dedupeSafeZoneNotices(messages: import('../types').ChatMessage[]): import('../types').ChatMessage[] {
  let seen = false;
  return messages.filter((m) => {
    if (m.sender === 'system' && isSafeZoneNotice(m.text)) {
      if (seen) return false;
      seen = true;
    }
    return true;
  });
}

/** Sent by the server when the other person pressed Continue first. */
export const CONTINUE_QUESTION = 'Would you like to continue chat?';

/** The question is answered once the chat is kept. */
export function stripContinueQuestion(messages: import('../types').ChatMessage[]): import('../types').ChatMessage[] {
  return messages.filter((m) => !(m.sender === 'system' && m.text === CONTINUE_QUESTION));
}

/** Strip Safe Zone banners and the answered question (e.g. when reopening from inbox). */
export function stripSafeZoneNotices(messages: import('../types').ChatMessage[]): import('../types').ChatMessage[] {
  return stripContinueQuestion(messages).filter((m) => !(m.sender === 'system' && isSafeZoneNotice(m.text)));
}
