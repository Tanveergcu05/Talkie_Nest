#!/usr/bin/env node
/**
 * Production-release config + report honesty gate.
 * Exit 0 when the report matches the evaluated verdict (including NOT READY).
 * Exit 1 if the report claims READY while blockers remain, or the report is missing.
 */
import { validateProductionReleaseReport } from './productionReleaseRules.mjs';

const result = validateProductionReleaseReport();
const { evaluation } = result;

console.log('=== TalkieNest production-release evaluation ===\n');
console.log(`Verdict: ${evaluation.verdict}`);
if (evaluation.blockers.length) {
  console.log('\nBlockers:');
  evaluation.blockers.forEach((b) => console.log(`  ✗ ${b}`));
}
if (evaluation.warnings.length) {
  console.log('\nWarnings:');
  evaluation.warnings.forEach((w) => console.log(`  ⚠ ${w}`));
}

if (!result.ok) {
  console.error('\nProduction-release report validation FAILED:');
  result.errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}

console.log('\nReport matches evaluation.');
if (evaluation.verdict === 'NOT READY') {
  console.log('Release recommendation is NOT READY — do not ship.');
}
process.exit(0);
