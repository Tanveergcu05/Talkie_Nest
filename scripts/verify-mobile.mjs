#!/usr/bin/env node
/**
 * Phase 8 — Mobile / EAS / Play Store release gate.
 *
 * Usage:
 *   npm run verify:mobile
 *   npm run verify:mobile -- --full   # + Phase 7 release gate
 */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateMobileRelease } from './mobileReleaseRules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const manifestOnly = process.argv.includes('--manifest-only');

const PHASE_ARTIFACTS = [
  ['Phase 8 — mobileReleaseRules', 'scripts/mobileReleaseRules.mjs'],
  ['Phase 8 — validate-mobile-release', 'scripts/validate-mobile-release.mjs'],
  ['Phase 8 — verify-mobile', 'scripts/verify-mobile.mjs'],
  ['Phase 8 — EAS config', 'mobile/eas.json'],
  ['Phase 8 — app config', 'mobile/app.config.ts'],
  ['Phase 8 — submit checklist', 'mobile/store/submit-checklist.md'],
  ['Phase 8 — play listing', 'mobile/store/play-store-listing.md'],
];

function run(label, cmd, args) {
  console.log(`  → ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✗ Mobile gate FAILED at: ${label}`);
    process.exit(1);
  }
}

console.log('=== TalkieNest Mobile Release Gate (Phase 8) ===\n');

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
  console.log('\n✓ Phase 8 artifact manifest OK');
  process.exit(0);
}

console.log('\n[1/2] Mobile / EAS / Play Store readiness');
const result = validateMobileRelease();
if (result.warnings.length) {
  console.log('\nWarnings:');
  result.warnings.forEach((w) => console.log(`  ⚠ ${w}`));
}
if (!result.ok) {
  console.error('\nMobile release validation FAILED:');
  result.errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}
console.log('  ✓ Mobile release validation passed');

if (full) {
  console.log('\n[2/2] Backend release gate (Phase 7)...');
  run('verify:release', 'npm', ['run', 'verify:release']);
} else {
  console.log('\n[2/2] Skipped backend gate (use --full or npm run verify:mobile:full)');
}

console.log('\n✓ Mobile release gate PASSED (Phase 8)');
