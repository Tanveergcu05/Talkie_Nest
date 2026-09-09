import { describe, expect, it } from 'vitest';
import { resolveSendProvider } from '../server/services/otpService.js';

describe('local OTP provider', () => {
  it('uses on-screen/dev OTP outside production (Firebase Phone Auth is not required locally)', () => {
    expect(process.env.NODE_ENV).not.toBe('production');
    expect(resolveSendProvider()).toBe('dev');
  });
});
