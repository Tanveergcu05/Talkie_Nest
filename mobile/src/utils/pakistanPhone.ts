/**
 * Pakistani mobile numbers:
 * - Local: 03XXXXXXXXX (11 digits)
 * - E.164: +923XXXXXXXXX
 * Display always uses one format: +92 3XX XXXXXXX
 *
 * Also accepts 0092… (international prefix) and pasted contact formats
 * with spaces / dashes. Extra trailing digits are ignored after a valid match.
 * Parse rules must stay in sync with server/utils/pakistanPhone.ts.
 */

function digitsOnly(raw: string): string {
  return raw.trim().replace(/\D/g, '');
}

/** Take a complete PK mobile from a digit string; ignore leftover trailing digits. */
function e164FromDigitString(digits: string): string | null {
  if (!digits) return null;
  if (digits.startsWith('00923') && digits.length >= 14) {
    const national = digits.slice(4, 14);
    if (/^3\d{9}$/.test(national)) return `+92${national}`;
  }
  if (digits.startsWith('923') && digits.length >= 12) {
    const national = digits.slice(2, 12);
    if (/^3\d{9}$/.test(national)) return `+92${national}`;
  }
  if (digits.startsWith('03') && digits.length >= 11) {
    const national = digits.slice(1, 11);
    if (/^3\d{9}$/.test(national)) return `+92${national}`;
  }
  if (digits.startsWith('3') && digits.length >= 10) {
    const national = digits.slice(0, 10);
    if (/^3\d{9}$/.test(national)) return `+92${national}`;
  }
  return null;
}

export function normalizePakistanPhone(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  return e164FromDigitString(digitsOnly(cleaned));
}

/** Digits after +92 (max 10), accepting 03… / +92… / 0092… / 923… / 3… while typing. */
export function toPakistanNationalDigits(raw: string): string {
  let d = digitsOnly(raw);
  if (d.startsWith('0092')) d = d.slice(4);
  else if (d.startsWith('92')) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
}

/** Display: 3001234567 → 300 1234567 */
export function formatPakistanNationalDisplay(nationalDigits: string): string {
  const d = nationalDigits.replace(/\D/g, '').slice(0, 10);
  if (d.length <= 3) return d;
  return `${d.slice(0, 3)} ${d.slice(3)}`;
}

/** Always show one format: +92 3XX XXXXXXX (empty → ''). */
export function formatPakistanPhoneDisplay(rawOrNational: string): string {
  const national = toPakistanNationalDigits(rawOrNational);
  if (!national) return '';
  return `+92 ${formatPakistanNationalDisplay(national)}`;
}

export function pakistanE164FromNational(nationalDigits: string): string | null {
  const d = nationalDigits.replace(/\D/g, '');
  if (/^3\d{9}$/.test(d)) return `+92${d}`;
  return null;
}

export function isValidPakistanPhone(raw: string): boolean {
  return normalizePakistanPhone(raw) !== null;
}

export const PAKISTAN_PHONE_HINT =
  'Pakistan mobile: 03XXXXXXXXX or +92 3XXXXXXXXX (Jazz/Zong/Telenor/Ufone)';

/** Why Send OTP rejected this field. Empty string means it looks complete. */
export function pakistanPhoneRejectReason(raw: string): string {
  const n = toPakistanNationalDigits(raw);
  if (!n) return PAKISTAN_PHONE_HINT;
  if (n.length < 10) {
    return `Number incomplete. Need 10 digits starting with 3 (example 300 1234567). You entered ${n.length}.`;
  }
  if (!/^3\d{9}$/.test(n)) {
    return 'Pakistan mobiles start with 3 after +92 (03XX…). This number is not a valid PK mobile.';
  }
  return PAKISTAN_PHONE_HINT;
}

/** Format local display: 3001234567 → 0300 1234567 */
export function formatPakistanLocalDisplay(nationalDigits: string): string {
  const d = nationalDigits.replace(/\D/g, '').slice(0, 10);
  if (!d) return '0';
  const withTrunk = `0${d}`;
  if (withTrunk.length <= 4) return withTrunk;
  return `${withTrunk.slice(0, 4)} ${withTrunk.slice(4)}`;
}
