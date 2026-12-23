import { getRandomBytes } from 'expo-crypto';

const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
const ALPHABET = `${LETTERS}23456789`;
const LENGTH = 10;
/** Bytes from here on would make the first characters of the alphabet more likely. */
const BYTE_LIMIT = 256 - (256 % ALPHABET.length);

/** Easy to copy by hand (no 0/O or 1/l), and always with a letter and a number, as the server asks. */
export function generateQuickStartPassword(): string {
  for (;;) {
    let password = '';
    while (password.length < LENGTH) {
      const [byte] = getRandomBytes(1);
      if (byte < BYTE_LIMIT) password += ALPHABET[byte % ALPHABET.length];
    }
    if (/[a-zA-Z]/.test(password) && /[2-9]/.test(password)) return password;
  }
}
