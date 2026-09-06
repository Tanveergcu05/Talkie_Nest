#!/usr/bin/env node
/**
 * Fails if production Docker would install frontend/unused packages,
 * or if the Socket.IO parser security pin is missing.
 * Usage: npm run validate:deps
 */
import { validateDependencyAudit } from './dependencyAuditRules.mjs';

const { ok, errors } = validateDependencyAudit();

if (ok) {
  console.log('Dependency classification passed (runtime vs frontend/dev, unused removals, parser pin).');
  process.exit(0);
}

console.error('Dependency classification FAILED:\n');
for (const err of errors) console.error(`  ✗ ${err}`);
process.exit(1);
