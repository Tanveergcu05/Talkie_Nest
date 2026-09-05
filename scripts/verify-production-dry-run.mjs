#!/usr/bin/env node
/**
 * Phase 11 — Production build dry-run gate (checklist automation + Phase 10 go-live).
 *
 * Usage:
 *   npm run verify:dry-run
 *   npm run verify:dry-run:full          # + full go-live gate (lint, test, build)
 *   npm run verify:dry-run -- --url http://localhost:3000   # stack smoke (after docker:prod)
 */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SHIP_ARTIFACTS } from './shipRules.mjs';
import { GO_LIVE_ARTIFACTS } from './productionQaRules.mjs';
import { DRY_RUN_ARTIFACTS, validateDryRunQa, runLiveSmoke } from './dryRunQaRules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const manifestOnly = process.argv.includes('--manifest-only');
const urlIdx = process.argv.indexOf('--url');
const liveUrl = urlIdx >= 0 ? process.argv[urlIdx + 1] : null;

const MASTER_MANIFEST = [...SHIP_ARTIFACTS, ...GO_LIVE_ARTIFACTS, ...DRY_RUN_ARTIFACTS];

function run(label, cmd, args) {
  console.log(`  → ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✗ Dry-run gate FAILED at: ${label}`);
    process.exit(1);
  }
}

console.log('=== TalkieNest Production Dry-Run Gate (Phase 11) ===\n');

console.log('[0] Master manifest (Phases 1–11)');
let manifestOk = true;
for (const [name, rel] of MASTER_MANIFEST) {
  if (existsSync(join(root, rel))) console.log(`  ✓ ${name}`);
  else {
    console.error(`  ✗ ${name} — missing ${rel}`);
    manifestOk = false;
  }
}
if (!manifestOk) process.exit(1);
if (manifestOnly) {
  console.log('\n✓ Dry-run manifest OK');
  process.exit(0);
}

console.log('\n[1/4] Production dry-run automation (Phase 11)');
const dry = validateDryRunQa();
if (dry.warnings.length) dry.warnings.forEach((w) => console.log(`  ⚠ ${w}`));
if (!dry.ok) {
  dry.errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}
console.log('  ✓ Dry-run checks passed');

console.log('\n[2/4] Go-live QA automation (Phase 10)');
run('validate:qa', 'npm', ['run', 'validate:qa']);

console.log('\n[3/4] Go-live gate (Phase 10)');
if (full) run('verify:go-live', 'npm', ['run', 'verify:go-live']);
else run('verify:go-live manifest', 'node', ['scripts/verify-go-live.mjs', '--manifest-only']);

if (liveUrl) {
  console.log(`\n[4/4] Stack smoke test → ${liveUrl}`);
  const live = runLiveSmoke(liveUrl.replace(/\/$/, ''));
  if (live.output) console.log(live.output);
  if (!live.ok) {
    console.error('\n✗ Stack smoke test failed');
    process.exit(live.status || 1);
  }
  console.log('  ✓ Stack smoke test passed');
} else {
  console.log('\n[4/4] Skipped stack smoke (use --url after npm run docker:prod)');
}

console.log('\n✓ Production dry-run gate PASSED (Phase 11)');
console.log('  Next: npm run dry-run:prod  (full Docker stack) — then manual sections C–G in docs/PHASE11-PRODUCTION-QA-CHECKLIST.md');
