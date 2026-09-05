const MIN_LEN = 8;
const MAX_LEN = 12;
const ALPHANUMERIC = /^[a-zA-Z0-9]+$/;
const HAS_LETTER = /[a-zA-Z]/;
const HAS_DIGIT = /[0-9]/;

export const PASSWORD_POLICY_HINT =
  'Password must be 8–12 characters with English letters and numbers mixed.';

export function validatePassword(password: unknown): string | null {
  if (typeof password !== 'string' || !password) return 'Password is required';
  if (password.length < MIN_LEN) {
    return `Password must be at least ${MIN_LEN} characters`;
  }
  if (password.length > MAX_LEN) {
    return `Password can be at most ${MAX_LEN} characters`;
  }
  if (!ALPHANUMERIC.test(password)) {
    return 'Password may only contain English letters and numbers';
  }
  if (!HAS_LETTER.test(password) || !HAS_DIGIT.test(password)) {
    return 'Password must mix English letters and numbers';
  }
  return null;
}
