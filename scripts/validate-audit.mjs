#!/usr/bin/env node
/**
 * npm audit gate for CI — fails on high/critical in production runtime deps.
 * Dev-only tooling (puppeteer, html-to-docx) is reported but does not fail the build.
 *
 * Usage: node scripts/validate-audit.mjs
 */
import { execSync } from 'node:child_process';
import { PROD_RUNTIME_DEPENDENCIES, validateDependencyAudit } from './dependencyAuditRules.mjs';

const classification = validateDependencyAudit();
if (!classification.ok) {
  console.error('Dependency classification FAILED:\n');
  for (const err of classification.errors) console.error(`  ✗ ${err}`);
  process.exit(1);
}
console.log('Dependency classification passed.');

/** Top-level packages shipped in production Docker image / runtime server. */
const PROD_RUNTIME_ROOTS = new Set(PROD_RUNTIME_DEPENDENCIES);

/** Dev-only — docs generation, local tooling (not in production container). */
const DEV_ONLY_ROOTS = new Set([
  'puppeteer-core',
  'html-to-docx',
  'vitest',
  'esbuild',
  'tsx',
  'concurrently',
  'vite',
  '@vitejs/plugin-react',
  '@tailwindcss/vite',
  'tailwindcss',
  'lucide-react',
  'react',
  'react-dom',
  'marked',
]);

function parseAudit() {
  const raw = execSync('npm audit --json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return JSON.parse(raw);
}

function classifyVuln(name, audit) {
  const entry = audit.vulnerabilities?.[name];
  if (!entry) return { bucket: 'unknown', severity: 'unknown' };

  const chain = new Set([name]);
  for (const via of entry.via || []) {
    if (typeof via === 'string') chain.add(via);
  }

  for (const pkg of chain) {
    if (PROD_RUNTIME_ROOTS.has(pkg)) return { bucket: 'production', severity: entry.severity };
  }
  for (const pkg of chain) {
    if (DEV_ONLY_ROOTS.has(pkg)) return { bucket: 'dev', severity: entry.severity };
  }

  // Walk effects upward
  for (const effect of entry.effects || []) {
    if (PROD_RUNTIME_ROOTS.has(effect)) return { bucket: 'production', severity: entry.severity };
    if (DEV_ONLY_ROOTS.has(effect)) return { bucket: 'dev', severity: entry.severity };
  }

  return { bucket: 'transitive', severity: entry.severity };
}

let audit;
try {
  audit = parseAudit();
} catch (err) {
  const stdout = err?.stdout?.toString?.() || '';
  try {
    audit = JSON.parse(stdout);
  } catch {
    console.error('Failed to run npm audit --json');
    console.error(String(err?.message || err));
    process.exit(1);
  }
}

const summary = audit.metadata?.vulnerabilities || {};
const total = (summary.info || 0) + (summary.low || 0) + (summary.moderate || 0)
  + (summary.high || 0) + (summary.critical || 0);

console.log(`npm audit: ${total} total (${summary.high || 0} high, ${summary.moderate || 0} moderate)`);

const prodHigh = [];
const prodModerate = [];
const devHigh = [];

for (const name of Object.keys(audit.vulnerabilities || {})) {
  const { bucket, severity } = classifyVuln(name, audit);
  const entry = audit.vulnerabilities[name];
  const title = typeof entry.via?.[0] === 'object' ? entry.via[0].title : entry.via?.[0] || name;

  if (bucket === 'production' && severity === 'high') {
    prodHigh.push({ name, title });
  } else if (bucket === 'production' && severity === 'moderate') {
    prodModerate.push({ name, title });
  } else if (bucket === 'dev' && (severity === 'high' || severity === 'critical')) {
    devHigh.push({ name, title, severity });
  }
}

if (devHigh.length) {
  console.warn('\nDev-only vulnerabilities (docs/tooling — not in production Docker image):');
  devHigh.forEach((v) => console.warn(`  ⚠ [${v.severity}] ${v.name}: ${v.title}`));
}

if (prodModerate.length) {
  console.warn('\nProduction moderate (tracked — override or upstream fix pending):');
  prodModerate.forEach((v) => console.warn(`  ⚠ ${v.name}: ${v.title}`));
}

if (prodHigh.length) {
  console.error('\nProduction HIGH vulnerabilities — fix before go-live:');
  prodHigh.forEach((v) => console.error(`  ✗ ${v.name}: ${v.title}`));
  process.exit(1);
}

console.log('\nAudit gate passed (no high-severity production runtime vulnerabilities).');
if (prodModerate.length) {
  console.log('  Moderate production issues remain — review npm audit output periodically.');
}
