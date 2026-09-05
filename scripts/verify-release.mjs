#!/usr/bin/env node
/**
 * Phase 7 — CI/CD & Docker release gate (workflows + Dockerfile + optional full launch).
 *
 * Usage:
 *   npm run verify:release              # workflows + Dockerfile checks
 *   npm run verify:release -- --full      # above + Phase 6 launch gate
 */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateCiWorkflows } from './ciWorkflowRules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const manifestOnly = process.argv.includes('--manifest-only');

const PHASE_ARTIFACTS = [
  ['Phase 7 — ci workflow rules', 'scripts/ciWorkflowRules.mjs'],
  ['Phase 7 — validate-ci-workflows', 'scripts/validate-ci-workflows.mjs'],
  ['Phase 7 — verify-release', 'scripts/verify-release.mjs'],
  ['Phase 7 — deploy workflow', '.github/workflows/deploy.yml'],
  ['Phase 7 — CI workflow', '.github/workflows/ci.yml'],
  ['Phase 7 — production Dockerfile', 'Dockerfile'],
  ['Phase 7 — docker compose helper', 'scripts/docker-prod-compose.mjs'],
];

function run(label, cmd, args) {
  console.log(`  → ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✗ Release gate FAILED at: ${label}`);
    process.exit(1);
  }
}

console.log('=== TalkieNest Release Gate (Phase 7) ===\n');

console.log('[0] Phase artifact manifest');
let manifestOk = true;
for (const [name, rel] of PHASE_ARTIFACTS) {
  if (existsSync(join(root, rel))) console.log(`  ✓ ${name}`);
  else {
    console.error(`  ✗ ${name} — missing ${rel}`);
    manifestOk = false;
  }
}
if (!manifestOk) process.exit(1);
if (manifestOnly) {
  console.log('\n✓ Phase 7 artifact manifest OK');
  process.exit(0);
}

console.log('\n[1/2] GitHub Actions + Dockerfile alignment');
const { ok, errors } = validateCiWorkflows();
if (!ok) {
  for (const err of errors) console.error(`  ✗ ${err}`);
  process.exit(1);
}
console.log('  ✓ Workflows and Dockerfile aligned with Phases 1–6');

if (full) {
  console.log('\n[2/2] Full launch gate (Phase 6)...');
  run('verify:launch', 'npm', ['run', 'verify:launch']);
} else {
  console.log('\n[2/2] Skipped full launch gate (use --full or npm run verify:release:full)');
}

console.log('\n✓ Release gate PASSED (Phase 7)');
