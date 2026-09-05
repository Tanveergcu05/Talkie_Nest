#!/usr/bin/env node
/**
 * Smoke-test a live or local production URL (post-deploy verification).
 * Usage:
 *   npm run smoke:test:prod -- --url https://api.yourdomain.com
 *   node scripts/validate-live-url.mjs --url http://localhost:3000
 */
import { runLiveSmoke } from './productionQaRules.mjs';

const urlIdx = process.argv.indexOf('--url');
const url = urlIdx >= 0 ? process.argv[urlIdx + 1] : process.env.SMOKE_TEST_URL;

if (!url) {
  console.error('Usage: node scripts/validate-live-url.mjs --url https://api.yourdomain.com');
  process.exit(1);
}

console.log(`=== Live deploy smoke test ===\nURL: ${url}\n`);

const result = runLiveSmoke(url.replace(/\/$/, ''));
if (result.output) console.log(result.output);

if (result.ok) {
  console.log('\n✓ Live deploy smoke test passed');
  process.exit(0);
}

console.error('\n✗ Live deploy smoke test failed');
process.exit(result.status || 1);
