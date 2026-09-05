#!/usr/bin/env node
/**
 * Phase 10 — automatable production QA checks (Phase 11 checklist subset).
 * Usage: npm run validate:qa
 */
import { validateProductionQa, printQaResult } from './productionQaRules.mjs';

process.exit(printQaResult(validateProductionQa()));
