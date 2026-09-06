#!/usr/bin/env node
/**
 * Device-readiness checklist + wiring gate.
 * Usage: npm run validate:device
 */
import { validateDeviceReadiness } from './deviceReadinessRules.mjs';

const { ok, errors, warnings } = validateDeviceReadiness();

if (warnings.length) {
  console.log('Warnings:');
  warnings.forEach((w) => console.log(`  ⚠ ${w}`));
}

if (ok) {
  console.log('Device-readiness checklist validation passed.');
  console.log('Physical device testing is still required — this gate does not claim it passed.');
  process.exit(0);
}

console.error('Device-readiness validation FAILED:\n');
for (const err of errors) console.error(`  ✗ ${err}`);
process.exit(1);
