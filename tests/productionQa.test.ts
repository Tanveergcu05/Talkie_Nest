import { describe, it, expect } from 'vitest';
import {
  validateProductionQa,
  checkGoLiveManifest,
  GO_LIVE_ARTIFACTS,
} from '../scripts/productionQaRules.mjs';

describe('validateProductionQa (Phase 10)', () => {
  it('passes for current repo go-live config', () => {
    const { ok, errors } = validateProductionQa({ root: process.cwd(), skipManifest: true });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('go-live manifest includes Phase 10 artifacts', () => {
    const { ok, missing } = checkGoLiveManifest({ root: process.cwd() });
    expect(missing, `Missing: ${missing.join(', ')}`).toEqual([]);
    expect(ok).toBe(true);
    expect(GO_LIVE_ARTIFACTS.length).toBeGreaterThanOrEqual(10);
  });

  it('fails when dry-run script omits Phase 10 validation', () => {
    const { ok, errors } = validateProductionQa({
      root: process.cwd(),
      skipManifest: true,
      readOverride: (rel: string) => {
        if (rel === 'scripts/production-dry-run.sh' || rel === 'scripts/production-dry-run.ps1') {
          return '# dry run without phase 10 step';
        }
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('production-dry-run.sh'))).toBe(true);
  });

  it('fails when smoke test missing required sections', () => {
    const { ok, errors } = validateProductionQa({
      root: process.cwd(),
      skipManifest: true,
      readOverride: (rel: string) => {
        if (rel === 'scripts/smoke-test-production.mjs') return '// incomplete smoke';
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('smoke-test-production.mjs'))).toBe(true);
  });
});
