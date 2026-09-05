#!/usr/bin/env node
/**
 * Phase 12 — Final deployment gate (deploy automation + Phase 11 dry-run).
 *
 * Usage:
 *   npm run verify:deploy
 *   npm run verify:deploy:full          # + full dry-run / go-live chain
 *   npm run verify:deploy -- --url https://api.yourdomain.com
 */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SHIP_ARTIFACTS } from './shipRules.mjs';
import { GO_LIVE_ARTIFACTS } from './productionQaRules.mjs';
import { DRY_RUN_ARTIFACTS } from './dryRunQaRules.mjs';
import { DEPLOY_ARTIFACTS, validateDeployQa, runLiveSmoke } from './deployQaRules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const manifestOnly = process.argv.includes('--manifest-only');
const urlIdx = process.argv.indexOf('--url');
const liveUrl = urlIdx >= 0 ? process.argv[urlIdx + 1] : null;

const MASTER_MANIFEST = [...SHIP_ARTIFACTS, ...GO_LIVE_ARTIFACTS, ...DRY_RUN_ARTIFACTS, ...DEPLOY_ARTIFACTS];

function run(label, cmd, args) {
  console.log(`  → ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✗ Deploy gate FAILED at: ${label}`);
    process.exit(1);
  }
}

console.log('=== TalkieNest Final Deployment Gate (Phase 12) ===\n');

console.log('[0] Master manifest (Phases 1–12)');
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
  console.log('\n✓ Deploy manifest OK');
  process.exit(0);
}

console.log('\n[1/5] Deployment automation (Phase 12)');
const deploy = validateDeployQa();
if (deploy.warnings.length) deploy.warnings.forEach((w) => console.log(`  ⚠ ${w}`));
if (!deploy.ok) {
  deploy.errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}
console.log('  ✓ Deploy checks passed');

console.log('\n[2/5] Production dry-run automation (Phase 11)');
run('validate:dry-run', 'npm', ['run', 'validate:dry-run']);

console.log('\n[3/5] Go-live QA automation (Phase 10)');
run('validate:qa', 'npm', ['run', 'validate:qa']);

console.log('\n[4/5] Prior phase manifests');
if (full) run('verify:dry-run', 'npm', ['run', 'verify:dry-run']);
else run('verify:dry-run manifest', 'node', ['scripts/verify-production-dry-run.mjs', '--manifest-only']);

if (liveUrl) {
  console.log(`\n[5/5] Live deploy smoke test → ${liveUrl}`);
  const live = runLiveSmoke(liveUrl.replace(/\/$/, ''));
  if (live.output) console.log(live.output);
  if (!live.ok) {
    console.error('\n✗ Live deploy smoke test failed');
    process.exit(live.status || 1);
  }
  console.log('  ✓ Live deploy smoke test passed');
} else {
  console.log('\n[5/5] Skipped live smoke (use --url https://api.yourdomain.com after VPS deploy)');
}

console.log('\n✓ Final deployment gate PASSED (Phase 12)');
console.log('  Launch: npm run deploy:full:sh  (VPS) — see docs/PHASE12-DEPLOYMENT.md');
