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
    interests: ['Books', 'Travel', 'Coffee'],
    style: 'soft',
    cityHint: 'Karachi',
  },
  {
    id: 'p-iqra',
    name: 'Iqra',
    gender: 'Female',
    age: 22,
    interests: ['Study', 'Music', 'Art'],
    style: 'curious',
    cityHint: 'Lahore',
  },
  {
    id: 'p-maham',
    name: 'Maham',
    gender: 'Female',
    age: 24,
    interests: ['Fashion', 'Food', 'Movies'],
    style: 'funny',
    cityHint: 'Islamabad',
  },
  {
    id: 'p-anaya',
    name: 'Anaya',
    gender: 'Female',
    age: 21,
    interests: ['Photography', 'Coffee', 'Travel'],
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
    id: 'p-rayyan',
    name: 'Rayyan',
    gender: 'Male',
    age: 23,
    interests: ['Gym', 'Music', 'Travel'],
    style: 'sporty',
    cityHint: 'Lahore',
  },
  {
    id: 'p-hassan',
    name: 'Hassan',
    gender: 'Male',
    age: 24,
    interests: ['Tech', 'Coffee', 'Movies'],
    style: 'curious',
    cityHint: 'Islamabad',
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

/** Last few persona ids per real user so a new search is not the same name. */
const recentPersonaByUser = new Map<string, string[]>();
const RECENT_KEEP = 4;

export function recentPersonaIds(userId?: string | null): string[] {
  if (!userId) return [];
  return recentPersonaByUser.get(userId) || [];
}

export function rememberPersona(userId: string | undefined | null, personaId: string): void {
  if (!userId || !personaId) return;
  const prev = recentPersonaByUser.get(userId) || [];
  recentPersonaByUser.set(
    userId,
    [personaId, ...prev.filter((id) => id !== personaId)].slice(0, RECENT_KEEP),
  );
}

/** Test helper */
export function resetRecentPersonasForTests(): void {
  recentPersonaByUser.clear();
}

/** Pick a human-like persona (always opposite gender when user is M/F). Rotates names. */
export function pickPersonaForUser(
  userGender?: string | null,
  userInterests: string[] = [],
  excludeIds: string[] = [],
): BotPersona {
  const want = oppositePersonaGender(userGender);
  const pool = PERSONAS.filter((p) => p.gender === want);
  const list = pool.length ? pool : PERSONAS;
  const fresh = list.filter((p) => !excludeIds.includes(p.id));
  const candidates = fresh.length ? fresh : list;

  const ranked = [...candidates].sort((a, b) => {
    const diff = interestScore(b, userInterests) - interestScore(a, userInterests);
    if (diff !== 0) return diff;
    return Math.random() - 0.5;
  });

  // Rotate among the top few so back-to-back searches are not the same person
  const slice = ranked.slice(0, Math.min(4, ranked.length));
  return slice[Math.floor(Math.random() * slice.length)] || ranked[0];
}

export function getPersonaById(id?: string | null): BotPersona | null {
  if (!id) return null;
  return PERSONAS.find((p) => p.id === id) ?? null;
}

export { PERSONAS };
