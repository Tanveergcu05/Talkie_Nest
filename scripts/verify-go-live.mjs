#!/usr/bin/env node
/**
 * Phase 10 — Go-live gate (production QA + unified ship gate).
 *
 * Usage:
 *   npm run verify:go-live
 *   npm run verify:go-live:full          # + production boot (Postgres + Redis)
 *   npm run verify:go-live -- --url https://api.yourdomain.com
 */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SHIP_ARTIFACTS } from './shipRules.mjs';
import { GO_LIVE_ARTIFACTS, validateProductionQa, runLiveSmoke } from './productionQaRules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const manifestOnly = process.argv.includes('--manifest-only');
const urlIdx = process.argv.indexOf('--url');
const liveUrl = urlIdx >= 0 ? process.argv[urlIdx + 1] : null;

const MASTER_MANIFEST = [...SHIP_ARTIFACTS, ...GO_LIVE_ARTIFACTS];

function run(label, cmd, args) {
  console.log(`  → ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✗ Go-live gate FAILED at: ${label}`);
    process.exit(1);
  }
}

console.log('=== TalkieNest Go-Live Gate (Phase 10) ===\n');

console.log('[0] Master manifest (Phases 1–10)');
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
  console.log('\n✓ Go-live manifest OK');
  process.exit(0);
}

console.log('\n[1/3] Production QA automation (Phase 10)');
const qa = validateProductionQa();
if (qa.warnings.length) qa.warnings.forEach((w) => console.log(`  ⚠ ${w}`));
if (!qa.ok) {
  qa.errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}
console.log('  ✓ Production QA checks passed');

console.log('\n[2/3] Unified ship gate (Phase 9)');
if (full) run('verify:ship:full', 'npm', ['run', 'verify:ship:full']);
else run('verify:ship', 'npm', ['run', 'verify:ship']);

if (liveUrl) {
  console.log(`\n[3/3] Live deploy smoke test → ${liveUrl}`);
  const live = runLiveSmoke(liveUrl.replace(/\/$/, ''));
  if (live.output) console.log(live.output);
  if (!live.ok) {
    console.error('\n✗ Live URL smoke test failed');
    process.exit(live.status || 1);
  }
  console.log('  ✓ Live deploy smoke test passed');
} else {
  console.log('\n[3/3] Skipped live URL test (use --url https://api.yourdomain.com after deploy)');
}

console.log('\n✓ Go-live gate PASSED (Phase 10)');
console.log('  Manual steps remain: Play Console listing, EAS secrets, device QA — see docs/PHASE11-PRODUCTION-QA-CHECKLIST.md');
