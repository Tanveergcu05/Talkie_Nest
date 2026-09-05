import { describe, it, expect } from 'vitest';
import {
  validateCoinLoadAmount,
  validateVerificationSubmission,
  validateReportReason,
} from '../server/utils/validation.js';
import { getCoinsForProduct, isValidProductId } from '../server/constants/products.js';
import { normalizeReportReason, labelForReportReason } from '../server/constants/reportReasons.js';

describe('validateCoinLoadAmount', () => {
  it('defaults to 500 when amount is omitted', () => {
    expect(validateCoinLoadAmount(undefined)).toEqual({ ok: true, amount: 500 });
  });

  it('accepts boundary values 1 and 10000', () => {
    expect(validateCoinLoadAmount(1)).toEqual({ ok: true, amount: 1 });
    expect(validateCoinLoadAmount(10_000)).toEqual({ ok: true, amount: 10_000 });
  });

  it('rejects zero, negative, and over-max amounts', () => {
    expect(validateCoinLoadAmount(0).ok).toBe(false);
    expect(validateCoinLoadAmount(-1).ok).toBe(false);
    expect(validateCoinLoadAmount(10_001).ok).toBe(false);
  });

  it('rejects fractions, NaN, and non-numeric strings', () => {
    expect(validateCoinLoadAmount(1.5).ok).toBe(false);
    expect(validateCoinLoadAmount(Number.NaN).ok).toBe(false);
    expect(validateCoinLoadAmount('abc').ok).toBe(false);
  });

  it('rejects null and empty string', () => {
    expect(validateCoinLoadAmount(null).ok).toBe(false);
    expect(validateCoinLoadAmount('').ok).toBe(false);
  });

  it('accepts numeric strings that parse to whole amounts', () => {
    expect(validateCoinLoadAmount('500')).toEqual({ ok: true, amount: 500 });
    expect(validateCoinLoadAmount('1e3')).toEqual({ ok: true, amount: 1000 });
  });
});

describe('validateVerificationSubmission', () => {
  const valid = {
    phone: '+1 (202) 555-1212',
    idCardBase64: 'front',
    idCardBackBase64: 'back',
    selfieBase64: 'face',
  };

  it('accepts a normal phone and all three images', () => {
    expect(validateVerificationSubmission(valid).phone).toBe('+1 (202) 555-1212');
  });

  it('trims whitespace on fields', () => {
    const result = validateVerificationSubmission({
      ...valid,
      phone: '  +12025551212  ',
      idCardBase64: '  front  ',
    });
    expect(result.phone).toBe('+12025551212');
    expect(result.idCardBase64).toBe('front');
  });

  it('rejects missing or too-short phone', () => {
    expect(() => validateVerificationSubmission({ ...valid, phone: '' })).toThrow(/phone/i);
    expect(() => validateVerificationSubmission({ ...valid, phone: '123456789' })).toThrow(/phone/i);
  });

  it('rejects phone longer than 20 characters', () => {
    expect(() => validateVerificationSubmission({
      ...valid,
      phone: '+123456789012345678901',
    })).toThrow(/phone/i);
  });

  it('rejects letters and special symbols in phone', () => {
    expect(() => validateVerificationSubmission({ ...valid, phone: '555-hello-12' })).toThrow(/invalid characters/i);
  });

  it('rejects missing ID or selfie', () => {
    expect(() => validateVerificationSubmission({ ...valid, idCardBase64: '' })).toThrow(/front/i);
    expect(() => validateVerificationSubmission({ ...valid, idCardBackBase64: '  ' })).toThrow(/back/i);
    expect(() => validateVerificationSubmission({ ...valid, selfieBase64: undefined })).toThrow(/selfie/i);
  });

  it('rejects oversized image payloads', () => {
    const huge = 'x'.repeat(2_000_001);
    expect(() => validateVerificationSubmission({ ...valid, selfieBase64: huge })).toThrow(/too large/i);
  });
});

describe('report reasons', () => {
  it('normalizes ids and labels case-insensitively', () => {
    expect(normalizeReportReason('spam')).toBe('Spam or scam');
    expect(normalizeReportReason('SPAM')).toBe('Spam or scam');
    expect(validateReportReason('Harassment or bullying')).toBe('Harassment or bullying');
  });

  it('rejects empty, null, and unknown values', () => {
    expect(() => normalizeReportReason('')).toThrow(/reason/i);
    expect(() => normalizeReportReason('   ')).toThrow(/reason/i);
    expect(() => normalizeReportReason(null)).toThrow(/reason/i);
    expect(() => normalizeReportReason(12)).toThrow(/reason/i);
    expect(() => normalizeReportReason('not-a-reason')).toThrow(/valid report reason/i);
  });

  it('rejects reasons over 500 characters', () => {
    expect(() => normalizeReportReason('a'.repeat(501))).toThrow(/500/);
  });

  it('labels stored ids and missing values for admin UI', () => {
    expect(labelForReportReason('underage')).toBe('Appears underage');
    expect(labelForReportReason(null)).toBe('No reason');
    expect(labelForReportReason(undefined)).toBe('No reason');
    expect(labelForReportReason('custom leftover')).toBe('custom leftover');
  });
});

describe('coin product catalog', () => {
  it('rejects unknown, empty, and unexpected product ids', () => {
    expect(isValidProductId('coins_500')).toBe(true);
    expect(isValidProductId('')).toBe(false);
    expect(isValidProductId('coins_9999')).toBe(false);
    expect(() => getCoinsForProduct('not-a-sku')).toThrow(/Unknown product/);
  });
});
