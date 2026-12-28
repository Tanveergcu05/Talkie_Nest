/**
 * Finds phone numbers hidden in chat text, without blocking normal numbers ("5 baje", "I am 25").
 * server/utils/contactFilter.ts and mobile/src/utils/contactFilter.ts are identical copies: change both (a test compares them).
 */
const NUMBER_WORDS: Record<string, string> = {
  zero: '0', sifar: '0', one: '1', ek: '1', aik: '1', two: '2', do: '2', three: '3', teen: '3',
  four: '4', char: '4', chaar: '4', five: '5', paanch: '5', panch: '5', six: '6', chay: '6', chhe: '6',
  seven: '7', saat: '7', eight: '8', aath: '8', nine: '9', nau: '9',
};
/** "double three", "triple zero" */
const REPEATS: Record<string, number> = { double: 2, dabal: 2, triple: 3, tripple: 3 };
/** Start of each Unicode decimal block people type in: ASCII, Arabic, Urdu, Devanagari, Bengali. */
const DIGIT_BLOCKS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6];
const MIN_PHONE_DIGITS = 7;
/** A round amount such as 12000000 rupees. Phone numbers are longer, or start with a zero. */
const ROUND_AMOUNT = /^(?=\d{7,9}$)[1-9]\d{0,3}0+$/;
const DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g;

function toAsciiDigits(text: string): string {
  // Full-width and styled digits (e.g. "０３" or "𝟬𝟯") become plain ones first.
  return Array.from(text.normalize('NFKC'), (ch) => {
    const code = ch.codePointAt(0)!;
    const zero = DIGIT_BLOCKS.find((start) => code >= start && code <= start + 9);
    return zero === undefined ? ch : String(code - zero);
  }).join('');
}

/** Every run of digits, reading number words and ignoring separators between them. */
function digitRuns(text: string): string[] {
  const plain = toAsciiDigits(text).toLowerCase()
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(DATE, ' x ');
  const runs: string[] = [];
  let run = '';
  let repeat = 1;
  for (const token of plain.match(/\d|\p{L}+|\S/gu) ?? []) {
    const digit = /^\d$/.test(token) ? token : Object.hasOwn(NUMBER_WORDS, token) ? NUMBER_WORDS[token] : null;
    if (digit !== null) {
      run += digit.repeat(repeat);
      repeat = 1;
    } else if (Object.hasOwn(REPEATS, token)) {
      repeat = REPEATS[token];
    } else if (/\p{L}/u.test(token)) {
      if (run) runs.push(run);
      run = '';
      repeat = 1;
    }
    // Anything else is a separator: spaces, dots, dashes, brackets, emoji.
  }
  if (run) runs.push(run);
  return runs;
}

export function looksLikePhoneNumber(text: string): boolean {
  return digitRuns(text).some((run) => (
    run.length >= MIN_PHONE_DIGITS && new Set(run).size > 1 && !ROUND_AMOUNT.test(run)
  ));
}

/** Digits of a message that is only a number piece ("0301"), else ''. Used to join split numbers. */
export function numberPiece(text: string): string {
  const runs = digitRuns(text);
  const words = toAsciiDigits(text).toLowerCase().match(/\p{L}+/gu) ?? [];
  const onlyNumbers = words.every((w) => Object.hasOwn(NUMBER_WORDS, w) || Object.hasOwn(REPEATS, w));
  return onlyNumbers && runs.length === 1 && runs[0].length >= 2 ? runs[0] : '';
}
