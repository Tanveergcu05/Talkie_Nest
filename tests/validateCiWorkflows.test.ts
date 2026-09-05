import { describe, it, expect } from 'vitest';
import { validateCiWorkflows } from '../scripts/ciWorkflowRules.mjs';

describe('validateCiWorkflows (Phase 7)', () => {
  it('passes for current ci.yml, deploy.yml, and Dockerfile', () => {
    const { ok, errors } = validateCiWorkflows({ root: process.cwd() });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('fails when deploy.yml omits --env-file .env.production', () => {
    const deploy = `# fake
node-version: '22'
validate:audit
verify:prod-bundle
verify:boot
postgres:
redis:
smoke-test-production.mjs
validate-production-env.mjs
`;
    const { ok, errors } = validateCiWorkflows({
      root: process.cwd(),
      readOverride: (rel: string) => {
        if (rel === '.github/workflows/deploy.yml') return deploy;
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('--env-file .env.production'))).toBe(true);
  });

  it('fails when ci.yml is missing a top-level on: trigger', () => {
    const ci = `# fake
name: CIon:
node-version: '22'
validate:audit
verify:prod-bundle
verify:boot
validate:ship
validate:qa
validate:dry-run
validate:deploy
postgres:
redis:
`;
    const { ok, errors } = validateCiWorkflows({
      root: process.cwd(),
      readOverride: (rel: string) => {
        if (rel === '.github/workflows/ci.yml') return ci;
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('top-level on: trigger'))).toBe(true);
  });
});
