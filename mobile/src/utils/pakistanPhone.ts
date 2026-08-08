/**
 * Pakistani mobile numbers:
 * - Local: 03XXXXXXXXX (11 digits)
 * - E.164: +923XXXXXXXXX (12 digits after +, or 923…)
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
  // Already +92… handled via digits path above
  return null;
}

export function isValidPakistanPhone(raw: string): boolean {
  return normalizePakistanPhone(raw) !== null;
}

export const PAKISTAN_PHONE_HINT =
  'Pakistan mobile: +923001234567 or 03001234567';
