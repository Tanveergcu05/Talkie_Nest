#!/usr/bin/env node
/**
 * Ensures the production bundle does not load Vite at module init (dev-only dependency).
 * Usage: npm run build && npm run verify:prod-bundle
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const bundle = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'server.cjs');

if (!existsSync(bundle)) {
  console.error('Missing dist/server.cjs — run npm run build first');
  process.exit(1);
}

const source = readFileSync(bundle, 'utf8');

// Top-of-file synchronous require('vite') was the production memory/startup issue.
const topChunk = source.slice(0, 4000);
if (/(?:^|[;\n])\s*(?:var|const|let)\s+\w+\s*=\s*require\(["']vite["']\)/m.test(topChunk)) {
  console.error('Production bundle loads vite synchronously at startup — use dynamic import in server/index.ts');
  process.exit(1);
}

// Dev branch should still reference vite for local `npm run dev` via tsx (not this bundle in prod).
if (!source.includes('vite')) {
  console.warn('Note: production bundle has no vite reference (OK if static SPA only).');
}

console.log('Production bundle check passed (vite not loaded at module init).');
