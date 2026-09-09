import { describe, it, expect } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import {
  sendVerificationOtp,
  confirmVerificationOtp,
  confirmFirebaseTestPhone,
  FIREBASE_TEST_PHONE_CODES,
} from '../server/services/otpService.js';

function registerUser() {
  return memoryStore.register({
    fullName: 'OtpUser',
    age: 24,
    gender: 'Male',
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

describe('phone OTP', () => {
  it('sends a code for a Pakistan number without requiring Firebase Admin', async () => {
    const user = registerUser();
    const result = await sendVerificationOtp(user.id, '03001234567');
    expect(result.ok).toBe(true);
    expect(result.phone).toBe('+923001234567');
  });

  it('confirms the registered Firebase test number', async () => {
    const user = registerUser();
    await sendVerificationOtp(user.id, '+923001234567');
    const confirmed = await confirmFirebaseTestPhone(user.id, '+923001234567', FIREBASE_TEST_PHONE_CODES['+923001234567']);
    expect(confirmed.ok).toBe(true);
    expect(confirmed.phoneVerified).toBe(true);
    expect(confirmed.phone).toBe('+923001234567');
  });

  it('rejects the wrong test-number code', async () => {
    const user = registerUser();
    await sendVerificationOtp(user.id, '+923001234567');
    await expect(confirmFirebaseTestPhone(user.id, '+923001234567', '000000'))
      .rejects.toThrow(/wrong code/i);
  });

  it('fallback send issues a server OTP that can be confirmed', async () => {
    const user = registerUser();
    const sent = await sendVerificationOtp(user.id, '03001111222', { fallback: true });
    expect(sent.ok).toBe(true);
    const code = 'devCode' in sent ? sent.devCode : undefined;
    expect(code).toMatch(/^\d{6}$/);
    const confirmed = await confirmVerificationOtp(user.id, code!);
    expect(confirmed.phoneVerified).toBe(true);
    expect(confirmed.phone).toBe('+923001111222');
  });
});
