const MIN_COIN_LOAD = 1;
const MAX_COIN_LOAD = 10_000;
const MAX_BASE64_IMAGE = 2_000_000;
const MIN_PHONE_LENGTH = 10;
const MAX_PHONE_LENGTH = 20;
const MIN_REGISTER_AGE = 18;
const MAX_AGE = 120;
const MAX_DISPLAY_NAME = 100;
const MAX_INTERESTS = 5;
const MAX_INTEREST_LEN = 40;
const MIN_GIFT_AMOUNT = 50;
const MAX_CHAT_TEXT = 2000;

export { normalizeReportReason as validateReportReason } from '../constants/reportReasons.js';
export {
  MIN_REGISTER_AGE,
  MAX_AGE,
  MAX_DISPLAY_NAME,
  MAX_INTERESTS,
  MIN_GIFT_AMOUNT,
  MAX_CHAT_TEXT,
};

/** Whole numbers only — rejects NaN, Infinity, floats, and non-numbers. */
export function isWholeNumber(raw: unknown, min: number, max = Number.MAX_SAFE_INTEGER): raw is number {
  return typeof raw === 'number'
    && Number.isFinite(raw)
    && Number.isInteger(raw)
    && raw >= min
    && raw <= max;
}

export function validateDisplayName(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new Error('Display name is required');
  }
  const name = raw.trim();
  if (!name) throw new Error('Display name is required');
  if (name.length > MAX_DISPLAY_NAME) {
    throw new Error(`Display name must be ${MAX_DISPLAY_NAME} characters or less`);
  }
  return name;
}

export function validateRegisterAge(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') {
    throw new Error(`Age must be between ${MIN_REGISTER_AGE} and ${MAX_AGE}`);
  }
  const age = Number(raw);
  if (!Number.isFinite(age) || !Number.isInteger(age)) {
    throw new Error(`Age must be between ${MIN_REGISTER_AGE} and ${MAX_AGE}`);
  }
  if (age < MIN_REGISTER_AGE || age > MAX_AGE) {
    throw new Error(`Age must be between ${MIN_REGISTER_AGE} and ${MAX_AGE}`);
  }
  return age;
}

export function validateInterests(raw: unknown, required: boolean): string[] {
  if (raw === undefined || raw === null) {
    if (required) throw new Error('Please select at least one interest');
    return [];
  }
  if (!Array.isArray(raw)) throw new Error('Interests must be an array');
  if (raw.length > MAX_INTERESTS) throw new Error(`Maximum ${MAX_INTERESTS} interests allowed`);
  const cleaned = raw.map((item) => String(item).trim()).filter(Boolean);
  if (cleaned.some((item) => item.length > MAX_INTEREST_LEN)) {
    throw new Error(`Each interest must be ${MAX_INTEREST_LEN} characters or less`);
  }
  if (required && cleaned.length === 0) {
    throw new Error('Please select at least one interest');
  }
  return cleaned;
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
