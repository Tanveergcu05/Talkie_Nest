const MIN_COIN_LOAD = 1;
const MAX_COIN_LOAD = 10_000;
/** Data-URI string cap (~4 MB binary). App compresses on device so any original photo size uploads. */
const MAX_BASE64_IMAGE = 5_500_000;
const MIN_PHONE_LENGTH = 10;
const MAX_PHONE_LENGTH = 20;

export { normalizeReportReason as validateReportReason } from '../constants/reportReasons.js';

export const MIN_USER_AGE = 18;
export const MAX_USER_AGE = 120;
export const MAX_INTEREST_SELECTIONS = 5;
export const MAX_INTEREST_CHARS = 40;

export function normalizeAge(raw: unknown): number {
  const age = Number(raw);
  if (!Number.isFinite(age) || age < MIN_USER_AGE || age > MAX_USER_AGE) {
    throw new Error(`Age must be between ${MIN_USER_AGE} and ${MAX_USER_AGE}`);
  }
  return Math.round(age);
}

export function normalizeInterests(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new Error('Interests must be an array');
  if (raw.length > MAX_INTEREST_SELECTIONS) {
    throw new Error(`Maximum ${MAX_INTEREST_SELECTIONS} interests allowed`);
  }
  const interests = raw.map((item) => String(item).trim()).filter(Boolean);
  if (interests.length === 0) throw new Error('Select at least 1 interest');
  if (interests.some((item) => item.length > MAX_INTEREST_CHARS)) {
    throw new Error(`Each interest must be ${MAX_INTEREST_CHARS} characters or less`);
  }
  return interests;
}

export function validateCoinLoadAmount(raw: unknown): { ok: true; amount: number } | { ok: false; error: string } {
  const amount = raw === undefined ? 500 : Number(raw);
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) {
    return { ok: false, error: 'amount must be a whole number' };
  }
  if (amount < MIN_COIN_LOAD || amount > MAX_COIN_LOAD) {
    return { ok: false, error: `amount must be between ${MIN_COIN_LOAD} and ${MAX_COIN_LOAD}` };
  }
  return { ok: true, amount };
}

export function validateVerificationSubmission(data: {
  phone?: string;
  idCardBase64?: string;
  idCardBackBase64?: string;
  selfieBase64?: string;
}): {
  phone: string;
  idCardBase64: string;
  idCardBackBase64: string;
  selfieBase64: string;
} {
  const phone = data.phone?.trim() ?? '';
  const idCardBase64 = data.idCardBase64?.trim() ?? '';
  const idCardBackBase64 = data.idCardBackBase64?.trim() ?? '';
  const selfieBase64 = data.selfieBase64?.trim() ?? '';

  if (!phone || phone.length < MIN_PHONE_LENGTH || phone.length > MAX_PHONE_LENGTH) {
    throw new Error('Enter a valid phone number.');
  }
  if (!/^[+\d\s()-]+$/.test(phone)) {
    throw new Error('Phone number contains invalid characters.');
  }
  if (!idCardBase64) throw new Error('Upload the front of your ID card.');
  if (!idCardBackBase64) throw new Error('Upload the back of your ID card.');
  if (!selfieBase64) throw new Error('Please upload a selfie.');
  if (
    idCardBase64.length > MAX_BASE64_IMAGE
    || idCardBackBase64.length > MAX_BASE64_IMAGE
    || selfieBase64.length > MAX_BASE64_IMAGE
  ) {
    throw new Error('Uploaded images are too large.');
  }
  return { phone, idCardBase64, idCardBackBase64, selfieBase64 };
}
