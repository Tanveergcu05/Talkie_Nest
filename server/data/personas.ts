/**
 * Human-like silent partners for when no real user is waiting.
 * Never label these as AI in the product UI.
 */

export type PersonaStyle = 'soft' | 'chill' | 'funny' | 'sporty' | 'curious';

export type BotPersona = {
  id: string;
  name: string;
  gender: 'Male' | 'Female';
  age: number;
  interests: string[];
  style: PersonaStyle;
  /** Light city vibe for sim replies (not shown as a hard fact). */
  cityHint?: string;
};

const PERSONAS: BotPersona[] = [
  // Girls — used when the real user is Male
  {
    id: 'p-ayesha',
    name: 'Ayesha',
    gender: 'Female',
    age: 22,
    interests: ['Music', 'Dramas', 'Coffee'],
    style: 'soft',
    cityHint: 'Lahore',
  },
  {
    id: 'p-hira',
    name: 'Hira',
    gender: 'Female',
    age: 24,
    interests: ['Travel', 'Photography', 'Food'],
    style: 'curious',
    cityHint: 'Islamabad',
  },
  {
    id: 'p-zara',
    name: 'Zara',
    gender: 'Female',
    age: 23,
    interests: ['Fashion', 'Music', 'Movies'],
    style: 'funny',
    cityHint: 'Karachi',
  },
  {
    id: 'p-sana',
    name: 'Sana',
    gender: 'Female',
    age: 21,
    interests: ['Books', 'Coffee', 'Art'],
    style: 'soft',
    cityHint: 'Multan',
  },
  {
    id: 'p-laiba',
    name: 'Laiba',
    gender: 'Female',
    age: 25,
    interests: ['Fitness', 'Travel', 'Music'],
    style: 'chill',
    cityHint: 'Lahore',
  },
  {
    id: 'p-noor',
    name: 'Noor',
    gender: 'Female',
    age: 22,
    interests: ['Cooking', 'Dramas', 'Shopping'],
    style: 'funny',
    cityHint: 'Faisalabad',
  },
  // Boys — used when the real user is Female
  {
    id: 'p-hamza',
    name: 'Hamza',
    gender: 'Male',
    age: 24,
    interests: ['Cricket', 'Gym', 'Music'],
    style: 'sporty',
    cityHint: 'Lahore',
  },
  {
    id: 'p-bilal',
    name: 'Bilal',
    gender: 'Male',
    age: 23,
    interests: ['Gaming', 'Movies', 'Tech'],
    style: 'chill',
    cityHint: 'Karachi',
  },
  {
    id: 'p-ali',
    name: 'Ali',
    gender: 'Male',
    age: 26,
    interests: ['Travel', 'Food', 'Photography'],
    style: 'curious',
    cityHint: 'Islamabad',
  },
  {
    id: 'p-zain',
    name: 'Zain',
    gender: 'Male',
    age: 22,
    interests: ['Football', 'Music', 'Coffee'],
    style: 'funny',
    cityHint: 'Rawalpindi',
  },
  {
    id: 'p-usman',
    name: 'Usman',
    gender: 'Male',
    age: 25,
    interests: ['Business', 'Cars', 'Travel'],
    style: 'chill',
    cityHint: 'Karachi',
  },
  {
    id: 'p-ahmed',
    name: 'Ahmed',
    gender: 'Male',
    age: 21,
    interests: ['Study', 'Music', 'Cricket'],
    style: 'soft',
    cityHint: 'Peshawar',
  },
];

export function oppositePersonaGender(userGender?: string | null): 'Male' | 'Female' {
  const g = (userGender || '').toLowerCase();
  if (g === 'male') return 'Female';
  if (g === 'female') return 'Male';
  return Math.random() < 0.5 ? 'Male' : 'Female';
}

function interestScore(persona: BotPersona, userInterests: string[]): number {
  if (!userInterests.length) return 0;
  const userSet = new Set(userInterests.map((i) => i.toLowerCase()));
  let score = 0;
  for (const tag of persona.interests) {
    if (userSet.has(tag.toLowerCase())) score += 2;
  }
  return score;
}

/** Pick a stable human-like persona (always opposite gender when user is M/F). */
export function pickPersonaForUser(
  userGender?: string | null,
  userInterests: string[] = [],
): BotPersona {
  const want = oppositePersonaGender(userGender);
  const pool = PERSONAS.filter((p) => p.gender === want);
  const list = pool.length ? pool : PERSONAS;

  const ranked = [...list].sort((a, b) => {
    const diff = interestScore(b, userInterests) - interestScore(a, userInterests);
    if (diff !== 0) return diff;
    return Math.random() - 0.5;
  });

  // Among top interest matches, pick randomly so chats don't feel identical
  const topScore = interestScore(ranked[0], userInterests);
  const top = ranked.filter((p) => interestScore(p, userInterests) === topScore);
  return top[Math.floor(Math.random() * top.length)] || ranked[0];
}

export function getPersonaById(id?: string | null): BotPersona | null {
  if (!id) return null;
  return PERSONAS.find((p) => p.id === id) ?? null;
}

export { PERSONAS };
