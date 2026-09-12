/**
 * Pakistani mobile parse shared by API OTP + unit tests.
 * Keep behavior in sync with mobile/src/utils/pakistanPhone.ts.
 */

function digitsOnly(raw: string): string {
  return raw.trim().replace(/\D/g, '');
}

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

export function toPakistanNationalDigits(raw: string): string {
  let d = digitsOnly(raw);
  if (d.startsWith('0092')) d = d.slice(4);
  else if (d.startsWith('92')) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  return d.slice(0, 10);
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
