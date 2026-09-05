const MIN_LEN = 8;
const MAX_LEN = 72;
const HAS_LETTER = /[a-zA-Z]/;
const HAS_DIGIT = /[0-9]/;

export const PASSWORD_POLICY_HINT =
  'Password must be 8–72 characters with letters and numbers. Symbols are allowed.';

export function sanitizePasswordInput(value: string): string {
  return value.slice(0, MAX_LEN);
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Please enter a password.';
  if (password.length < MIN_LEN) {
    return `Password must be at least ${MIN_LEN} characters.`;
  }
  if (password.length > MAX_LEN) {
    return `Password can be at most ${MAX_LEN} characters.`;
  }
  if (!HAS_LETTER.test(password) || !HAS_DIGIT.test(password)) {
    return 'Mix English letters and numbers in your password.';
  }
  return null;
}
