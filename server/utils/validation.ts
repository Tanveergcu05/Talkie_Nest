const MIN_COIN_LOAD = 1;
const MAX_COIN_LOAD = 10_000;
const MAX_BASE64_IMAGE = 2_000_000;
const MIN_PHONE_LENGTH = 10;
const MAX_PHONE_LENGTH = 20;

export { normalizeReportReason as validateReportReason } from '../constants/reportReasons.js';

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
