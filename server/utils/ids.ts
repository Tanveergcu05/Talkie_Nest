const GENDERS = ['Male', 'Female', 'Non-binary'];

const TALKIE_ID_RE = /^[a-zA-Z0-9_-]{3,32}$/;

/** Human-looking names for silent AI partners (never shown as TN-#####). */
const AI_GIRL_NAMES = [
  'Louna', 'Alia', 'Aliza', 'Sonia', 'Saba', 'Noreen', 'Ayesha', 'Hira',
  'Zara', 'Mariam', 'Sara', 'Fatima', 'Iqra', 'Maham', 'Laiba', 'Areeba',
  'Mehak', 'Noor', 'Eman', 'Hania', 'Rida', 'Amna', 'Kiran', 'Sana',
  'Dua', 'Anaya', 'Hoorain', 'Minahil', 'Aiza', 'Yusra',
];

const AI_BOY_NAMES = [
  'Ahmed', 'Bilal', 'Omar', 'Hamza', 'Ali', 'Zain', 'Hassan', 'Usman',
  'Rayyan', 'Ayaan', 'Ibrahim', 'Yusuf', 'Haris', 'Saad', 'Faisal', 'Rehan',
  'Daniyal', 'Taha', 'Arham', 'Shahzaib', 'Hammad', 'Sameer', 'Nabeel', 'Farhan',
  'Kashif', 'Junaid', 'Asad', 'Imran', 'Talha', 'Azan',
];

export function genderToSuffix(gender?: string): 'M' | 'F' | 'N' {
  const g = (gender || '').toLowerCase();
  if (g === 'male') return 'M';
  if (g === 'female') return 'F';
  return 'N';
}

/** Opposite gender for silent AI partners (boy ↔ girl). Non-binary → random M/F. */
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
  const trimmed = id.trim();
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

export function normalizeUserId(id: string): string {
  return id.trim();
}

/** Case-insensitive key for uniqueness checks */
export function userIdKey(id: string): string {
  return id.trim().toUpperCase();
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

function pickAiName(gender: 'Male' | 'Female'): string {
  const pool = gender === 'Female' ? AI_GIRL_NAMES : AI_BOY_NAMES;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Silent partner for when no real peer is available.
 * Looks like a normal human: first name + opaque id (never TN-##### / "AI").
 */
export function generateAiPeer(interests: string[], userGender?: string) {
  const gender = oppositeGender(userGender);
  const name = pickAiName(gender);
  const id = `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return {
    id,
    name,
    age: Math.floor(Math.random() * 8) + 20,
    gender,
    interests: interests.length ? interests.slice(0, 5) : ['Music', 'Travel', 'Coffee'],
    displayId: name,
  };
}

export { GENDERS, AI_GIRL_NAMES, AI_BOY_NAMES };
