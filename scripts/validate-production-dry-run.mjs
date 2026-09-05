#!/usr/bin/env node
/**
 * Phase 11 — automatable dry-run / production build QA checks.
 * Usage: npm run validate:dry-run
 */
import { validateDryRunQa, printDryRunResult } from './dryRunQaRules.mjs';

process.exit(printDryRunResult(validateDryRunQa()));
