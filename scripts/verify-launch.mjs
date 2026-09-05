#!/usr/bin/env node
/**
 * Phase 6 — unified launch verification gate (Phases 1–5 artifacts + full pipeline).
 *
 * Usage:
 *   npm run verify:launch           # code gate (no Postgres/Redis required)
 *   npm run verify:launch:full      # + production boot smoke (needs Postgres + Redis)
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const manifestOnly = process.argv.includes('--manifest-only');
const skipLint = process.argv.includes('--skip-lint');
const skipTest = process.argv.includes('--skip-test');

/** Expected files from Phases 1–5 hardening — catches accidental deletions. */
const PHASE_ARTIFACTS = [
  ['Phase 1 — moduleRefs', 'server/utils/moduleRefs.ts'],
  ['Phase 1 — CI boot smoke', 'scripts/ci-boot-smoke.mjs'],
  ['Phase 2 — redisUrl', 'server/config/redisUrl.ts'],
  ['Phase 2 — validate-production-env', 'scripts/validate-production-env.mjs'],
  ['Phase 3 — secureCompare', 'server/utils/secureCompare.ts'],
  ['Phase 3 — validate-audit', 'scripts/validate-audit.mjs'],
  ['Phase 4 — verify-prod-bundle', 'scripts/verify-prod-bundle.mjs'],
  ['Phase 4 — PRODUCTION-READINESS', 'docs/PRODUCTION-READINESS.md'],
  ['Phase 5 — socketAdapter config', 'server/config/socketAdapter.ts'],
  ['Phase 5 — redisAdapter', 'server/sockets/redisAdapter.ts'],
  ['Phase 6 — verify-launch', 'scripts/verify-launch.mjs'],
  ['Phase 6 — inline-api-smoke', 'scripts/inline-api-smoke.mjs'],
  ['Phase 7 — validate-ci-workflows', 'scripts/validate-ci-workflows.mjs'],
  ['Phase 7 — ci workflow rules', 'scripts/ciWorkflowRules.mjs'],
  ['Phase 7 — verify-release', 'scripts/verify-release.mjs'],
  ['Phase 7 — deploy workflow', '.github/workflows/deploy.yml'],
  ['Phase 7 — Dockerfile', 'Dockerfile'],
  ['Phase 8 — mobileReleaseRules', 'scripts/mobileReleaseRules.mjs'],
  ['Phase 8 — validate-mobile-release', 'scripts/validate-mobile-release.mjs'],
  ['Phase 8 — verify-mobile', 'scripts/verify-mobile.mjs'],
];

function run(label, cmd, args) {
  console.log(`  → ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✗ Launch gate FAILED at: ${label}`);
    process.exit(1);
  }
}

console.log('=== TalkieNest Launch Verification Gate (Phase 6) ===\n');

console.log('[0] Phase artifact manifest');
let manifestOk = true;
for (const [name, rel] of PHASE_ARTIFACTS) {
  if (existsSync(join(root, rel))) {
    console.log(`  ✓ ${name}`);
  } else {
    console.error(`  ✗ ${name} — missing ${rel}`);
    manifestOk = false;
  }
}
if (!manifestOk) process.exit(1);
if (manifestOnly) {
  console.log('\n✓ Phase artifact manifest OK');
  process.exit(0);
}

const steps = [];
if (!skipLint) steps.push(['TypeScript lint', 'npm', ['run', 'lint']]);
if (!skipTest) steps.push(['Unit & integration tests', 'npm', ['test']]);
steps.push(['npm audit gate', 'npm', ['run', 'validate:audit']]);
steps.push(['Production build', 'npm', ['run', 'build']]);
steps.push(['Bundle — no Vite at startup', 'npm', ['run', 'verify:prod-bundle']]);
steps.push(['Dev bundle boot smoke', 'npm', ['run', 'verify:bundle']]);
if (full) {
  steps.push(['Production boot + API smoke', 'npm', ['run', 'verify:boot']]);
}

const total = steps.length;
for (let index = 0; index < steps.length; index++) {
  const [label, cmd, args] = steps[index];
  console.log(`\n[${index + 1}/${total}] ${label}`);
  run(label, cmd, args);
}

console.log('\n✓ Launch verification gate PASSED (Phase 6)');
if (!full) {
  console.log('  Tip: npm run verify:launch:full  (needs Postgres + Redis via npm run docker:up)');
}
