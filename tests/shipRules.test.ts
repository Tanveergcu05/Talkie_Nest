import { describe, it, expect } from 'vitest';
import { validateShipReadiness, checkShipManifest, SHIP_ARTIFACTS } from '../scripts/shipRules.mjs';

describe('validateShipReadiness (Phase 9)', () => {
  it('passes for current repo ship config', () => {
    const { ok, errors } = validateShipReadiness({ root: process.cwd(), skipGit: true });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('master manifest includes Phases 1–9 artifacts', () => {
    const { ok, missing } = checkShipManifest({ root: process.cwd() });
    expect(missing, `Missing: ${missing.join(', ')}`).toEqual([]);
    expect(ok).toBe(true);
    expect(SHIP_ARTIFACTS.length).toBeGreaterThanOrEqual(20);
  });

  it('fails when nginx template lacks WebSocket upgrade', () => {
    const { ok, errors } = validateShipReadiness({
      root: process.cwd(),
      skipGit: true,
      skipManifest: true,
      readOverride: (rel: string) => {
        if (rel === 'deploy/nginx/nginx.conf.template') return '# broken template';
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('Upgrade'))).toBe(true);
  });
});
