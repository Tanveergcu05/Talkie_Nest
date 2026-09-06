#!/usr/bin/env node
/**
 * Device-readiness verification.
 *
 *   npm run verify:device        # checklist + mobile/EAS config
 *   npm run verify:device:full   # + secrets, lint, tests, audit, build
 *
 * Never reports physical-device PASS. That requires a filled checklist
 * from a real phone.
 */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateDeviceReadiness, DEVICE_CHECKLIST_PATH } from './deviceReadinessRules.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const full = process.argv.includes('--full');

function run(label, cmd, args) {
  console.log(`  → ${label}`);
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    console.error(`\n✗ Device-readiness FAILED at: ${label}`);
    process.exit(1);
  }
}

console.log('=== TalkieNest Device Readiness ===\n');
console.log('PHYSICAL DEVICE TESTING HAS NOT BEEN PERFORMED in this gate.\n');

if (!existsSync(join(root, DEVICE_CHECKLIST_PATH))) {
  console.error(`Missing ${DEVICE_CHECKLIST_PATH}`);
  process.exit(1);
}
console.log(`  ✓ Checklist present: ${DEVICE_CHECKLIST_PATH}`);

const result = validateDeviceReadiness();
if (result.warnings.length) {
  console.log('\nWarnings:');
  result.warnings.forEach((w) => console.log(`  ⚠ ${w}`));
}
if (!result.ok) {
  console.error('\nDevice-readiness validation FAILED:');
  result.errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}
console.log('  ✓ Checklist structure and wiring');

console.log('\n[automated] Mobile / EAS config');
run('validate:mobile', 'npm', ['run', 'validate:mobile']);
run('validate:eas', 'npm', ['run', 'validate:eas']);

if (full) {
  console.log('\n[automated --full] CI-equivalent static checks');
  run('validate:secrets', 'npm', ['run', 'validate:secrets']);
  run('validate:workflows', 'npm', ['run', 'validate:workflows']);
  run('lint', 'npm', ['run', 'lint']);
  run('test', 'npm', ['run', 'test']);
  run('validate:audit', 'npm', ['run', 'validate:audit']);
  run('build', 'npm', ['run', 'build']);
  run('verify:prod-bundle', 'npm', ['run', 'verify:prod-bundle']);
}

console.log('\n✓ Automated device-readiness checks PASSED');
console.log('✗ MANUAL DEVICE VERIFICATION REQUIRED on a real phone — see docs/DEVICE-TEST-CHECKLIST.md');
process.exit(0);
