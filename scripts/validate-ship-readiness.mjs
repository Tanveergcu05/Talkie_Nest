#!/usr/bin/env node
/**
 * Phase 9 — infrastructure + git ship readiness (no test suite).
 * Usage: npm run validate:ship
 */
import { validateShipReadiness, printShipResult } from './shipRules.mjs';

const skipGit = process.argv.includes('--skip-git');
const result = validateShipReadiness({ skipGit });
process.exit(printShipResult(result));
