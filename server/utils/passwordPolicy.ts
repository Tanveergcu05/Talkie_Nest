const MIN_LEN = 8;
const MAX_LEN = 64;
/** Printable ASCII without spaces: letters, numbers and symbols such as @#!_- */
const ALLOWED_CHARS = /^[\x21-\x7E]+$/;
const HAS_LETTER = /[a-zA-Z]/;
const HAS_DIGIT = /[0-9]/;

export const PASSWORD_POLICY_HINT =
  'Password must be at least 8 characters and mix English letters and numbers. Symbols are allowed.';

export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required';
  if (password.length < MIN_LEN) {
    return `Password must be at least ${MIN_LEN} characters`;
  }
  if (password.length > MAX_LEN) {
    return `Password can be at most ${MAX_LEN} characters`;
  }
  if (!ALLOWED_CHARS.test(password)) {
    return 'Password may only contain English letters, numbers and symbols (no spaces)';
  }
  if (!HAS_LETTER.test(password) || !HAS_DIGIT.test(password)) {
    return 'Password must mix English letters and numbers';
  }
  return null;
}
