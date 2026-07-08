export const TRUTH_DARES = [
  'Truth: What is the most embarrassing nickname you have ever had?',
  'Dare: Send your favorite song\'s lyrics right now!',
  'Truth: If you could disappear and start a new identity, what would your name be?',
  'Dare: Speak in a funny accent for your next audio message!',
  'Truth: What is your secret green-flag in a companion?',
];

export const ICEBREAKERS = [
  'Suna hai ephemeral chats me dil ki baat asani se nikal jati hai. True?',
  'If our chat vanishes in 90 seconds, what is one thing we must remember?',
  'Chai vs Coffee? The ultimate test of peer compatibility!',
  'Any secret hidden spots in your city that tourists don\'t know about?',
  'What was the last movie that made you think for days?',
];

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

/** Strip Safe Zone banners (e.g. when reopening from inbox). */
export function stripSafeZoneNotices(messages: import('../types').ChatMessage[]): import('../types').ChatMessage[] {
  return messages.filter((m) => !(m.sender === 'system' && isSafeZoneNotice(m.text)));
}
