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
  {
    id: 'p-fatima',
    name: 'Fatima',
    gender: 'Female',
    age: 23,
    interests: ['Study', 'Books', 'Coffee'],
    style: 'soft',
    cityHint: 'Karachi',
  },
  {
    id: 'p-maha',
    name: 'Maha',
    gender: 'Female',
    age: 24,
    interests: ['Travel', 'Food', 'Movies'],
    style: 'chill',
    cityHint: 'Lahore',
  },
  {
    id: 'p-iqra',
    name: 'Iqra',
    gender: 'Female',
    age: 21,
    interests: ['Music', 'Art', 'Shopping'],
    style: 'funny',
    cityHint: 'Islamabad',
  },
  {
    id: 'p-rida',
    name: 'Rida',
    gender: 'Female',
    age: 22,
    interests: ['Photography', 'Coffee', 'Travel'],
    style: 'curious',
    cityHint: 'Rawalpindi',
  },
  {
    id: 'p-anum',
    name: 'Anum',
    gender: 'Female',
    age: 25,
    interests: ['Fitness', 'Dramas', 'Food'],
    style: 'sporty',
    cityHint: 'Peshawar',
  },
  {
    id: 'p-esha',
    name: 'Esha',
    gender: 'Female',
    age: 23,
    interests: ['Fashion', 'Movies', 'Music'],
    style: 'chill',
    cityHint: 'Multan',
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
  {
    id: 'p-hassan',
    name: 'Hassan',
    gender: 'Male',
    age: 24,
    interests: ['Gym', 'Travel', 'Food'],
    style: 'sporty',
    cityHint: 'Lahore',
  },
  {
    id: 'p-omar',
    name: 'Omar',
    gender: 'Male',
    age: 23,
    interests: ['Movies', 'Coffee', 'Tech'],
    style: 'chill',
    cityHint: 'Islamabad',
  },
  {
    id: 'p-saad',
    name: 'Saad',
    gender: 'Male',
    age: 22,
    interests: ['Football', 'Gaming', 'Music'],
    style: 'funny',
    cityHint: 'Karachi',
  },
  {
    id: 'p-rayyan',
    name: 'Rayyan',
    gender: 'Male',
    age: 21,
    interests: ['Study', 'Cricket', 'Movies'],
    style: 'curious',
    cityHint: 'Faisalabad',
  },
  {
    id: 'p-danish',
    name: 'Danish',
    gender: 'Male',
    age: 26,
    interests: ['Cars', 'Music', 'Travel'],
    style: 'chill',
    cityHint: 'Multan',
  },
  {
    id: 'p-taha',
    name: 'Taha',
    gender: 'Male',
    age: 25,
    interests: ['Photography', 'Coffee', 'Gym'],
    style: 'soft',
    cityHint: 'Lahore',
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

function weightedPick(list: BotPersona[], userInterests: string[]): BotPersona {
  const weights = list.map((p) => 1 + interestScore(p, userInterests));
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < list.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return list[i];
  }
  return list[list.length - 1];
}

/**
 * Pick a human-like persona (always opposite gender when user is M/F).
 * Each new search should feel like a different person — recently used ids are skipped.
 */
export function pickPersonaForUser(
  userGender?: string | null,
  userInterests: string[] = [],
  excludeIds: string[] = [],
): BotPersona {
  const want = oppositePersonaGender(userGender);
  const gendered = PERSONAS.filter((p) => p.gender === want);
  const base = gendered.length ? gendered : PERSONAS;
  const fresh = excludeIds.length
    ? base.filter((p) => !excludeIds.includes(p.id))
    : base;
  const list = fresh.length ? fresh : base;
  return weightedPick(list, userInterests);
}

export function getPersonaById(id?: string | null): BotPersona | null {
  if (!id) return null;
  return PERSONAS.find((p) => p.id === id) ?? null;
}

export { PERSONAS };
