import { MatchedFriend } from '../types';

const PEER_NAMES = ['TN-48291X', 'TN-30294M', 'TN-58291Z', 'TN-71904K', 'TN-84012P'];
const GENDERS = ['Male', 'Female', 'Non-binary'];
const DEFAULT_INTERESTS = ['Travel', 'Coffee', 'Music', 'Gaming', 'Art'];

export function getGenderLetter(gender?: string | null): 'M' | 'F' | 'N' {
  const g = (gender ?? '').toLowerCase();
  if (g === 'male' || g === 'boy') return 'M';
  if (g === 'female' || g === 'girl') return 'F';
  return 'N';
}

/** Single-letter gender suffix for display IDs (M / F / N). */
export function getGenderSuffix(gender?: string | null): string {
  return getGenderLetter(gender);
}

export function generateRandomMatch(interests: string[]): MatchedFriend {
  return {
    id: `peer-${Date.now()}`,
    name: PEER_NAMES[Math.floor(Math.random() * PEER_NAMES.length)],
    age: Math.floor(Math.random() * 8) + 20,
    gender: GENDERS[Math.floor(Math.random() * GENDERS.length)],
    interests: interests.length ? interests : DEFAULT_INTERESTS.slice(0, 2),
  };
}

export function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
