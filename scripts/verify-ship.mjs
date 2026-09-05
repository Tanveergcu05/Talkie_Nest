#!/usr/bin/env node
/**
 * Phase 9 — Grand unified ship gate (Phases 1–8 + git/infra).
 *
 * Usage:
 *   npm run verify:ship           # manifest + infra + quick phase gates
 *   npm run verify:ship:full      # above + production boot (Postgres + Redis)
 */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SHIP_ARTIFACTS, validateShipReadiness } from './shipRules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');
const manifestOnly = process.argv.includes('--manifest-only');
const skipGit = process.argv.includes('--skip-git');

function run(label, cmd, args) {
  console.log(`  → ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✗ Ship gate FAILED at: ${label}`);
    process.exit(1);
  }
}

console.log('=== TalkieNest Unified Ship Gate (Phase 9) ===\n');

console.log('[0] Master artifact manifest (Phases 1–9)');
let manifestOk = true;
for (const [name, rel] of SHIP_ARTIFACTS) {
  if (existsSync(join(root, rel))) console.log(`  ✓ ${name}`);
  else {
    console.error(`  ✗ ${name} — missing ${rel}`);
    manifestOk = false;
  }
}
if (!manifestOk) process.exit(1);
if (manifestOnly) {
  console.log('\n✓ Ship artifact manifest OK');
  process.exit(0);
}

console.log('\n[1/5] Git hygiene + infra (nginx, SSL, Docker, PM2)');
const ship = validateShipReadiness({ skipGit });
if (ship.warnings.length) {
  ship.warnings.forEach((w) => console.log(`  ⚠ ${w}`));
}
if (!ship.ok) {
  ship.errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}
console.log('  ✓ Ship readiness checks passed');

console.log('\n[2/5] Secrets gitignore');
run('validate:secrets', 'npm', ['run', 'validate:secrets']);

console.log('\n[3/5] CI/CD workflows (Phase 7)');
run('validate:workflows', 'npm', ['run', 'validate:workflows']);

console.log('\n[4/5] Mobile / EAS (Phase 8)');
run('validate:mobile', 'npm', ['run', 'validate:mobile']);

console.log('\n[5/5] Backend launch gate (Phase 6)');
if (full) {
  run('verify:launch:full', 'npm', ['run', 'verify:launch:full']);
} else {
  run('verify:launch', 'npm', ['run', 'verify:launch']);
}

console.log('\n✓ Unified ship gate PASSED (Phase 9)');
if (!full) {
  console.log('  Tip: npm run verify:ship:full  (needs Postgres + Redis via npm run docker:up)');
}
