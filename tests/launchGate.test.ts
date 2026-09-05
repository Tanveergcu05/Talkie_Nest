import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Keep in sync with scripts/verify-launch.mjs PHASE_ARTIFACTS */
const PHASE_ARTIFACTS = [
  'server/utils/moduleRefs.ts',
  'scripts/ci-boot-smoke.mjs',
  'server/config/redisUrl.ts',
  'scripts/validate-production-env.mjs',
  'server/utils/secureCompare.ts',
  'scripts/validate-audit.mjs',
  'scripts/verify-prod-bundle.mjs',
  'docs/PRODUCTION-READINESS.md',
  'server/config/socketAdapter.ts',
  'server/sockets/redisAdapter.ts',
  'scripts/verify-launch.mjs',
  'scripts/inline-api-smoke.mjs',
  'scripts/validate-ci-workflows.mjs',
  'scripts/ciWorkflowRules.mjs',
  'scripts/verify-release.mjs',
  'scripts/mobileReleaseRules.mjs',
  'scripts/validate-mobile-release.mjs',
  'scripts/verify-mobile.mjs',
  '.github/workflows/deploy.yml',
  'Dockerfile',
];

describe('launch gate manifest (Phases 1–7)', () => {
  it('includes all hardening artifacts', () => {
    const missing = PHASE_ARTIFACTS.filter((rel) => !existsSync(join(process.cwd(), rel)));
    expect(missing, `Missing: ${missing.join(', ')}`).toEqual([]);
  });
});
