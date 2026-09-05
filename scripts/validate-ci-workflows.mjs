#!/usr/bin/env node
/**
 * Validates GitHub Actions workflows and Dockerfile match Phases 1–6 hardening.
 * Usage: npm run validate:workflows
 */
import { validateCiWorkflows } from './ciWorkflowRules.mjs';

const { ok, errors } = validateCiWorkflows();

if (ok) {
  console.log('Workflow + Dockerfile validation passed (Phase 7).');
  process.exit(0);
}

console.error('Workflow + Dockerfile validation FAILED:\n');
for (const err of errors) console.error(`  ✗ ${err}`);
process.exit(1);
