const GENDERS = ['Male', 'Female', 'Non-binary'];

const TALKIE_ID_RE = /^[a-zA-Z0-9_-]{3,32}$/;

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

export function generateAiPeer(interests: string[], userGender?: string) {
  const gender = oppositeGender(userGender);
  const seq = Math.floor(Math.random() * 90000) + 10000;
  const name = formatSequentialUserId(seq, gender);
  // Opaque id — looks like a normal user so the client cannot flag it as AI from the id alone
  const id = `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return {
    id,
    name,
    age: Math.floor(Math.random() * 8) + 20,
    gender,
    interests: interests.length ? interests : ['Travel', 'Coffee'],
    displayId: '',
  };
}

export { GENDERS };
