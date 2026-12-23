import { pickPersonaForUser, type BotPersona, type PersonaStyle } from '../data/personas.js';

const GENDERS = ['Male', 'Female', 'Non-binary'];

const TALKIE_ID_RE = /^[a-zA-Z0-9_-]{3,32}$/;

/** @deprecated Prefer personas — kept for any legacy callers. */
const AI_GIRL_NAMES = [
  'Ayesha', 'Hira', 'Zara', 'Sana', 'Laiba', 'Noor', 'Mariam', 'Sara',
];

const AI_BOY_NAMES = [
  'Hamza', 'Bilal', 'Ali', 'Zain', 'Usman', 'Ahmed', 'Omar', 'Hassan',
];

export function genderToSuffix(gender?: string): 'M' | 'F' | 'N' {
  const g = (gender || '').toLowerCase();
  if (g === 'male') return 'M';
  if (g === 'female') return 'F';
  return 'N';
}

/** Opposite gender for AI partners (boy ↔ girl). Non-binary → random M/F. */
export function oppositeGender(gender?: string): 'Male' | 'Female' {
  const g = (gender || '').toLowerCase();
  if (g === 'male') return 'Female';
  if (g === 'female') return 'Male';
  return Math.random() < 0.5 ? 'Male' : 'Female';
}

export function formatSequentialUserId(seq: number, gender?: string): string {
  const suffix = genderToSuffix(gender);
  return `TN-${String(seq).padStart(5, '0')}-${suffix}`;
}

export function validateTalkieId(id: string): string | null {
  const trimmed = normalizeUserId(id);
  if (!trimmed) return 'Please enter your Talkie ID';
  if (trimmed.length < 3) return 'Talkie ID must be at least 3 characters';
  if (trimmed.length > 32) return 'Talkie ID can be at most 32 characters';
  if (!TALKIE_ID_RE.test(trimmed)) {
    return 'Use only English letters, numbers, hyphen (-), or underscore (_)';
  }
  return null;
}

export function isValidCustomUserId(id: string): boolean {
  return validateTalkieId(id) === null;
}

/** People also type the "@" that the app shows in front of a Talkie ID. */
export function normalizeUserId(id: string): string {
  return id.trim().replace(/^@/, '');
}

/** Case-insensitive key for uniqueness checks */
export function userIdKey(id: string): string {
  return normalizeUserId(id).toUpperCase();
}

const GENDER_SUFFIX_RE = /-[MFN]$/;

/**
 * Variants to try when looking up a User / Talkie ID.
 * e.g. TN-00042 → also TN-00042-M / -F / -N
 */
export function talkieIdLookupKeys(id: string): string[] {
  const key = userIdKey(id);
  if (!key) return [];
  const keys = [key];
  if (!GENDER_SUFFIX_RE.test(key)) {
    keys.push(`${key}-M`, `${key}-F`, `${key}-N`);
  } else {
    keys.push(key.replace(GENDER_SUFFIX_RE, ''));
  }
  return [...new Set(keys)];
}

/** @deprecated use formatSequentialUserId with store counter */
export function generateUserId(gender?: string): string {
  return formatSequentialUserId(Math.floor(Math.random() * 99999) + 1, gender);
}

export function generateRoomId(): string {
  return `room-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getGenderSuffix(gender: string): string {
  return genderToSuffix(gender);
}

/**
 * Silent partner for when no real peer is available.
 * Uses personas: boy → girl bot, girl → boy bot. Never labeled "AI" in UI.
 */
export function generateAiPeer(interests: string[], userGender?: string) {
  const persona: BotPersona = pickPersonaForUser(userGender, interests);
  // Blend persona interests with a bit of the user's so chat feels matched
  const blended = [
    ...persona.interests,
    ...interests.filter((t) => !persona.interests.some(
      (p) => p.toLowerCase() === t.toLowerCase(),
    )),
  ].slice(0, 5);
  const id = `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return {
    id,
    name: persona.name,
    age: persona.age,
    gender: persona.gender,
    interests: blended.length ? blended : persona.interests,
    displayId: persona.name,
    personaId: persona.id,
    style: persona.style as PersonaStyle,
    cityHint: persona.cityHint,
  };
}

export { GENDERS, AI_GIRL_NAMES, AI_BOY_NAMES };

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
