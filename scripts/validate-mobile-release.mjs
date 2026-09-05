#!/usr/bin/env node
/**
 * Full mobile / EAS / Play Store release readiness (Phase 8).
 * Usage: npm run validate:mobile
 */
import { runMobileReleaseCli } from './mobileReleaseRules.mjs';

process.exit(runMobileReleaseCli({ easOnly: false }));
