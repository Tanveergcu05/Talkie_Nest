const MIN_LEN = 8;
const MAX_LEN = 64;
/** Printable ASCII without spaces: letters, numbers and symbols such as @#!_- */
const ALLOWED_CHARS = /^[\x21-\x7E]+$/;
const HAS_LETTER = /[a-zA-Z]/;
const HAS_DIGIT = /[0-9]/;

export const PASSWORD_POLICY_HINT =
  'Password must be at least 8 characters and mix English letters and numbers. Symbols are allowed.';

export function sanitizePasswordInput(value: string): string {
  return value.replace(/[^\x21-\x7E]/g, '').slice(0, MAX_LEN);
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Please enter a password.';
  if (password.length < MIN_LEN) {
    return `Password must be at least ${MIN_LEN} characters.`;
  }
  if (password.length > MAX_LEN) {
    return `Password can be at most ${MAX_LEN} characters.`;
  }
  if (!ALLOWED_CHARS.test(password)) {
    return 'Use English letters, numbers or symbols (no spaces or emoji).';
  }
  if (!HAS_LETTER.test(password) || !HAS_DIGIT.test(password)) {
    return 'Mix English letters and numbers in your password.';
  }
  return null;
}
