import { describe, it, expect } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import {
  sendVerificationOtp,
  confirmVerificationOtp,
  confirmFirebaseTestPhone,
  isPhoneVerified,
  FIREBASE_TEST_PHONE_CODES,
} from '../server/services/otpService.js';

function user(name: string) {
  return memoryStore.register({
    fullName: name,
    age: 24,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

describe('OTP phone normalization and send', () => {
  it('normalizes Pakistan local numbers to +92 E.164', async () => {
    const u = user('Pk Phone');
    const sent = await sendVerificationOtp(u.id, '0300-1234567');
    expect(sent.ok).toBe(true);
    expect(sent.phone).toBe('+923001234567');
  });

  it('accepts spaced international numbers and Firebase US test numbers', async () => {
    const a = user('Intl Phone');
    const pk = await sendVerificationOtp(a.id, '+92 300 1234567');
    expect(pk.phone).toBe('+923001234567');
    const b = user('Us Test');
    const us = await sendVerificationOtp(b.id, '+1 (555) 555-0100');
    expect(us.phone).toBe('+15555550100');
  });

  it('rejects empty, letter, and too-short phones', async () => {
    const u = user('Bad Phone');
    await expect(sendVerificationOtp(u.id, '')).rejects.toThrow(/valid Pakistan number/i);
    await expect(sendVerificationOtp(u.id, 'abc')).rejects.toThrow(/valid Pakistan number/i);
    await expect(sendVerificationOtp(u.id, '12345')).rejects.toThrow(/valid Pakistan number/i);
  });

  it('enforces resend cooldown on repeated sends', async () => {
    const u = user('Cooldown');
    await sendVerificationOtp(u.id, '03001234567');
    await expect(sendVerificationOtp(u.id, '03001234567')).rejects.toThrow(/wait a moment/i);
  });
});

describe('OTP confirm', () => {
  it('confirms a valid 6-digit code and marks the phone verified', async () => {
    const u = user('Confirm Ok');
    const sent = await sendVerificationOtp(u.id, '03001234567');
    expect(sent).toHaveProperty('devCode');
    const code = (sent as { devCode?: string }).devCode!;
    expect(code).toMatch(/^\d{6}$/);
    const confirmed = await confirmVerificationOtp(u.id, code);
    expect(confirmed.ok).toBe(true);
    expect(confirmed.phoneVerified).toBe(true);
    const status = await isPhoneVerified(u.id);
    expect(status.verified).toBe(true);
    expect(status.phone).toBe('+923001234567');
  });

  it('rejects empty, short, and wrong codes', async () => {
    const u = user('Confirm Bad');
    await sendVerificationOtp(u.id, '03001234567');
    await expect(confirmVerificationOtp(u.id, '')).rejects.toThrow(/6-digit/);
    await expect(confirmVerificationOtp(u.id, '123')).rejects.toThrow(/6-digit/);
    await expect(confirmVerificationOtp(u.id, '000000')).rejects.toThrow(/Wrong code/);
  });

  it('fails when no code was requested', async () => {
    await expect(confirmVerificationOtp('missing-user', '123456')).rejects.toThrow(/Request a code first/);
  });
});

describe('Firebase test phone confirm', () => {
  it('accepts a registered test number with the matching code', async () => {
    const u = user('Fb Test');
    const [phone, code] = Object.entries(FIREBASE_TEST_PHONE_CODES)[0];
    const result = await confirmFirebaseTestPhone(u.id, phone, code);
    expect(result.ok).toBe(true);
    expect(result.phone).toBe(phone);
  });

  it('rejects unknown numbers and wrong codes', async () => {
    const u = user('Fb Bad');
    await expect(confirmFirebaseTestPhone(u.id, '+15555550999', '123456'))
      .rejects.toThrow(/not a registered Firebase test number/);
    const [phone] = Object.entries(FIREBASE_TEST_PHONE_CODES)[0];
    await expect(confirmFirebaseTestPhone(u.id, phone, '000000')).rejects.toThrow(/Wrong code/);
    await expect(confirmFirebaseTestPhone(u.id, phone, '')).rejects.toThrow(/Wrong code/);
  });
});
