/** One spelling for a phone number: 0300…, 300… and 92300… all become +92300…. */
export function normalizePhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  let digits = cleaned.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  digits = digits.replace(/\D/g, '');

  // Pakistan local 03XXXXXXXXX or 3XXXXXXXXX → +923XXXXXXXXX
  if (/^03\d{9}$/.test(digits)) return `+92${digits.slice(1)}`;
  if (/^3\d{9}$/.test(digits)) return `+92${digits}`;
  if (/^923\d{9}$/.test(digits)) return `+${digits}`;

  // Other E.164: keep +digits if already international-looking
  const loose = cleaned.replace(/[^\d+]/g, '');
  if (loose.startsWith('+') && /^\+\d{10,15}$/.test(loose)) return loose;
  if (/^\d{10,15}$/.test(digits)) return `+${digits}`;
  return loose;
}
