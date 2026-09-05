import { describe, it, expect } from 'vitest';
import {
  validateDryRunQa,
  checkDryRunManifest,
  DRY_RUN_ARTIFACTS,
} from '../scripts/dryRunQaRules.mjs';

describe('validateDryRunQa (Phase 11)', () => {
  it('passes for current repo dry-run config', () => {
    const { ok, errors } = validateDryRunQa({ root: process.cwd(), skipManifest: true });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('dry-run manifest includes Phase 11 artifacts', () => {
    const { ok, missing } = checkDryRunManifest({ root: process.cwd() });
    expect(missing, `Missing: ${missing.join(', ')}`).toEqual([]);
    expect(ok).toBe(true);
    expect(DRY_RUN_ARTIFACTS.length).toBeGreaterThanOrEqual(10);
  });

  it('fails when dry-run script omits Phase 11 validation', () => {
    const { ok, errors } = validateDryRunQa({
      root: process.cwd(),
      skipManifest: true,
      readOverride: (rel: string) => {
        if (rel === 'scripts/production-dry-run.sh' || rel === 'scripts/production-dry-run.ps1') {
          return '# dry run without phase 11 step';
        }
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('validate:dry-run'))).toBe(true);
  });

  it('fails when Phase 11 checklist missing server section', () => {
    const { ok, errors } = validateDryRunQa({
      root: process.cwd(),
      skipManifest: true,
      readOverride: (rel: string) => {
        if (rel === 'docs/PHASE11-PRODUCTION-QA-CHECKLIST.md') return '# incomplete checklist';
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('PHASE11'))).toBe(true);
  });
});
