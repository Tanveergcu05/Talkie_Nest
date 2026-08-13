/**
 * Pakistani mobile numbers:
 * - Local: 03XXXXXXXXX (11 digits)
 * - E.164: +923XXXXXXXXX
 * Display always uses one format: +92 3XX XXXXXXX
 */

export function normalizePakistanPhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;

  let digits = cleaned.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  digits = digits.replace(/\D/g, '');

  // 03XXXXXXXXX → 923XXXXXXXXX
  if (/^03\d{9}$/.test(digits)) {
    return `+92${digits.slice(1)}`;
  }
  // 3XXXXXXXXX (10 digits, missing leading 0)
  if (/^3\d{9}$/.test(digits)) {
    return `+92${digits}`;
  }
  // 923XXXXXXXXX
  if (/^923\d{9}$/.test(digits)) {
    return `+${digits}`;
  }
  return null;
}

/** Digits after +92 (max 10), accepting 03… / +92… / 923… / 3… while typing. */
export function toPakistanNationalDigits(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('92')) d = d.slice(2);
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
  'Use +92… or type/paste 03XXXXXXXXX';

/** Format local display: 3001234567 → 0300 1234567 */
export function formatPakistanLocalDisplay(nationalDigits: string): string {
  const d = nationalDigits.replace(/\D/g, '').slice(0, 10);
  if (!d) return '0';
  const withTrunk = `0${d}`;
  if (withTrunk.length <= 4) return withTrunk;
  return `${withTrunk.slice(0, 4)} ${withTrunk.slice(4)}`;
}
