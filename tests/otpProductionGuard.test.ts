import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import {
  otpDevFallbackAllowed,
  sendVerificationOtp,
} from '../server/services/otpService.js';
import { createAppChecker, registerUser, api } from './helpers/appFactory.js';

const OTP_SRC = readFileSync(join(__dirname, '../server/services/otpService.ts'), 'utf8');

describe('OTP production leak guard', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalSid = process.env.TWILIO_ACCOUNT_SID;
  const originalToken = process.env.TWILIO_AUTH_TOKEN;
  const originalFrom = process.env.TWILIO_FROM_NUMBER;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalSid === undefined) delete process.env.TWILIO_ACCOUNT_SID;
    else process.env.TWILIO_ACCOUNT_SID = originalSid;
    if (originalToken === undefined) delete process.env.TWILIO_AUTH_TOKEN;
    else process.env.TWILIO_AUTH_TOKEN = originalToken;
    if (originalFrom === undefined) delete process.env.TWILIO_FROM_NUMBER;
    else process.env.TWILIO_FROM_NUMBER = originalFrom;
  });

  it('never logs the raw OTP code', () => {
    expect(OTP_SRC).not.toMatch(/code=\$\{code\}/);
    expect(OTP_SRC).not.toMatch(/console\.info.*code/);
  });

  it('does not return devCode just because Twilio is missing', () => {
    expect(OTP_SRC).not.toMatch(
      /delivery\.channel === 'dev' \|\| env\.nodeEnv !== 'production'/,
    );
    expect(OTP_SRC).toMatch(/includeOtpDevCode/);
    expect(OTP_SRC).toMatch(/otpDevFallbackAllowed/);
  });

  it('throws in production when SMS cannot be sent and never returns the code', async () => {
    const user = memoryStore.register({
      fullName: 'Otp Prod Guard',
      age: 25,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    process.env.NODE_ENV = 'production';
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM_NUMBER;

    expect(otpDevFallbackAllowed()).toBe(false);
    await expect(sendVerificationOtp(user.id, '+15555550100')).rejects.toThrow(
      /set up/i,
    );
  });

  it('still returns the local-dev code outside production', async () => {
    expect(otpDevFallbackAllowed()).toBe(true);
    const app = createAppChecker();
    const { token } = await registerUser(app, 'Otp Dev Guard');
    const send = await api<{ provider?: string; devCode?: string }>(
      app,
      'POST',
      '/api/auth/verify/phone/send',
      { token, body: { phone: '03001234567' } },
    );
    expect(send.status).toBe(200);
    expect(send.body.provider).toBe('dev');
    expect(send.body.devCode).toBe('123456');
  });
});
