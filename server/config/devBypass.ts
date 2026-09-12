import { env } from './env.js';

function isTruthyFlag(name: string): boolean {
  const v = (process.env[name] || '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

export function isProductionEnv(): boolean {
  return env.nodeEnv === 'production' || process.env.NODE_ENV === 'production';
}

/**
 * Dev-only bypasses. Each has its own flag so a missing NODE_ENV=production
 * cannot turn all of them on at once. Always false in production.
 */
export function allowDevCoinLoad(): boolean {
  return !isProductionEnv() && isTruthyFlag('ALLOW_DEV_COIN_LOAD');
}

export function allowDevPurchases(): boolean {
  return !isProductionEnv() && isTruthyFlag('ALLOW_DEV_PURCHASES');
}

export function allowDevOtpBypass(): boolean {
  return !isProductionEnv() && isTruthyFlag('ALLOW_DEV_OTP');
}

export function allowDevAiEcho(): boolean {
  return !isProductionEnv() && isTruthyFlag('ALLOW_DEV_AI_ECHO');
}
