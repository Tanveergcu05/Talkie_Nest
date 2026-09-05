#!/usr/bin/env node
/**
 * Phase 12 — automatable deployment readiness checks.
 * Usage: npm run validate:deploy
 */
import { validateDeployQa, printDeployResult } from './deployQaRules.mjs';

process.exit(printDeployResult(validateDeployQa()));
