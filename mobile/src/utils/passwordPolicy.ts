const MIN_LEN = 8;
const MAX_LEN = 12;
const ALPHANUMERIC = /^[a-zA-Z0-9]+$/;
const HAS_LETTER = /[a-zA-Z]/;
const HAS_DIGIT = /[0-9]/;

export const PASSWORD_POLICY_HINT =
  'Password must be 8–12 characters with English letters and numbers mixed.';

export function sanitizePasswordInput(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, '').slice(0, MAX_LEN);
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Please enter a password.';
  if (password.length < MIN_LEN) {
    return `Password must be at least ${MIN_LEN} characters.`;
  }
  if (password.length > MAX_LEN) {
    return `Password can be at most ${MAX_LEN} characters.`;
  }
  if (!ALPHANUMERIC.test(password)) {
    return 'Use only English letters and numbers.';
  }
  if (!HAS_LETTER.test(password) || !HAS_DIGIT.test(password)) {
    return 'Mix English letters and numbers in your password.';
  }
  return null;
}
