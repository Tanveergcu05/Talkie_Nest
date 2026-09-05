import { describe, it, expect } from 'vitest';
import {
  validateDeployQa,
  checkDeployManifest,
  DEPLOY_ARTIFACTS,
} from '../scripts/deployQaRules.mjs';

describe('validateDeployQa (Phase 12)', () => {
  it('passes for current repo deploy config', () => {
    const { ok, errors } = validateDeployQa({ root: process.cwd(), skipManifest: true });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('deploy manifest includes Phase 12 artifacts', () => {
    const { ok, missing } = checkDeployManifest({ root: process.cwd() });
    expect(missing, `Missing: ${missing.join(', ')}`).toEqual([]);
    expect(ok).toBe(true);
    expect(DEPLOY_ARTIFACTS.length).toBeGreaterThanOrEqual(12);
  });

  it('fails when dry-run script omits Phase 12 validation', () => {
    const { ok, errors } = validateDeployQa({
      root: process.cwd(),
      skipManifest: true,
      readOverride: (rel: string) => {
        if (rel === 'scripts/production-dry-run.sh' || rel === 'scripts/production-dry-run.ps1') {
          return '# dry run without phase 12 step';
        }
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('validate:deploy'))).toBe(true);
  });

  it('fails when deploy script missing smoke tests', () => {
    const { ok, errors } = validateDeployQa({
      root: process.cwd(),
      skipManifest: true,
      readOverride: (rel: string) => {
        if (rel === 'scripts/deploy-production.sh') return '# deploy without smoke';
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('deploy-production.sh'))).toBe(true);
  });
});
