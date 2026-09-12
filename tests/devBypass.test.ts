import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  allowDevAiEcho,
  allowDevCoinLoad,
  allowDevOtpBypass,
  allowDevPurchases,
  isProductionEnv,
} from '../server/config/devBypass.js';

const OTP_SRC = readFileSync(join(__dirname, '../server/services/otpService.ts'), 'utf8');

describe('dev bypass flags (File 1 Phase 6 M3)', () => {
  it('is not production during tests', () => {
    expect(isProductionEnv()).toBe(false);
  });

  it('enables each bypass only when its own flag is on', () => {
    expect(allowDevCoinLoad()).toBe(true);
    expect(allowDevPurchases()).toBe(true);
    expect(allowDevOtpBypass()).toBe(true);
    expect(allowDevAiEcho()).toBe(true);

    const prev = process.env.ALLOW_DEV_COIN_LOAD;
    delete process.env.ALLOW_DEV_COIN_LOAD;
    expect(allowDevCoinLoad()).toBe(false);
    process.env.ALLOW_DEV_COIN_LOAD = prev;
  });

  it('keeps other bypasses on when one flag is off', () => {
    const prev = process.env.ALLOW_DEV_AI_ECHO;
    delete process.env.ALLOW_DEV_AI_ECHO;
    expect(allowDevAiEcho()).toBe(false);
    expect(allowDevCoinLoad()).toBe(true);
    expect(allowDevPurchases()).toBe(true);
    process.env.ALLOW_DEV_AI_ECHO = prev;
  });
});

describe('OTP CSPRNG (File 1 Phase 6 M1)', () => {
  it('generates OTP codes with crypto.randomInt', () => {
    expect(OTP_SRC).toMatch(/crypto\.randomInt\(100000, 1000000\)/);
    expect(OTP_SRC).not.toMatch(/Math\.random\(\) \* 900000/);
  });
});
