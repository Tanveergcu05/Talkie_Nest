#!/usr/bin/env node
/**
 * Validates mobile/eas.json structure and required production build settings.
 * Run: node scripts/validate-eas-config.mjs
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mobileDir = join(root, 'mobile');
const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}
function warn(msg) {
  warnings.push(msg);
}

// ── eas.json ──────────────────────────────────────────────────────────────────
const easPath = join(mobileDir, 'eas.json');
if (!existsSync(easPath)) {
  fail('mobile/eas.json not found');
  printAndExit();
}

let eas;
try {
  eas = JSON.parse(readFileSync(easPath, 'utf8'));
} catch (e) {
  fail(`mobile/eas.json is invalid JSON: ${e.message}`);
  printAndExit();
}

if (!eas.cli?.version) fail('eas.json: cli.version is required');
if (eas.cli?.appVersionSource !== 'remote') warn('eas.json: appVersionSource should be "remote" for store builds');

const requiredProfiles = ['development', 'preview', 'production'];
for (const profile of requiredProfiles) {
  if (!eas.build?.[profile]) fail(`eas.json: missing build profile "${profile}"`);
}

const preview = eas.build?.preview;
if (preview) {
  if (preview.distribution !== 'internal') fail('eas.json preview: distribution must be "internal"');
  if (preview.android?.buildType !== 'apk') fail('eas.json preview: android.buildType must be "apk"');
  const previewEnv = preview.env ?? {};
  for (const key of ['APP_VARIANT', 'EXPO_PUBLIC_API_URL', 'GOOGLE_SERVICES_JSON']) {
    if (!previewEnv[key]) fail(`eas.json preview.env: missing ${key}`);
  }
  if (previewEnv.APP_VARIANT !== 'preview') fail('eas.json preview.env: APP_VARIANT must be "preview"');
}

const production = eas.build?.production;
if (production) {
  if (production.distribution !== 'store') fail('eas.json production: distribution must be "store"');
  if (production.android?.buildType !== 'app-bundle') {
    fail('eas.json production: android.buildType must be "app-bundle" (AAB)');
  }
  if (!production.autoIncrement) warn('eas.json production: autoIncrement recommended for store builds');
  const prodEnv = production.env ?? {};
  for (const key of ['APP_VARIANT', 'EXPO_PUBLIC_API_URL', 'GOOGLE_SERVICES_JSON']) {
    if (!prodEnv[key]) fail(`eas.json production.env: missing ${key}`);
  }
  if (prodEnv.APP_VARIANT !== 'production') fail('eas.json production.env: APP_VARIANT must be "production"');
}

const submit = eas.submit?.production;
if (!submit?.android?.serviceAccountKeyPath) {
  fail('eas.json submit.production.android.serviceAccountKeyPath is required');
} else if (!submit.android.serviceAccountKeyPath.includes('google-play-service-account')) {
  warn('eas.json: serviceAccountKeyPath should point to google-play-service-account.json');
}

// Placeholder URLs are expected in template — warn only
for (const profile of ['preview', 'production']) {
  const url = eas.build?.[profile]?.env?.EXPO_PUBLIC_API_URL ?? '';
  if (url.includes('yourdomain.com')) {
    warn(`eas.json ${profile}: EXPO_PUBLIC_API_URL still has placeholder — override via EAS secrets before release`);
  }
}

// ── app.config.ts exists ──────────────────────────────────────────────────────
if (!existsSync(join(mobileDir, 'app.config.ts'))) {
  fail('mobile/app.config.ts not found');
}

// ── Example / credential templates ────────────────────────────────────────────
const templates = [
  'mobile/.env.production.example',
  'mobile/google-services.json.example',
  'mobile/store/google-play-service-account.json.example',
  'mobile/src/serverHost.production.example.json',
];
for (const rel of templates) {
  if (!existsSync(join(root, rel))) fail(`Missing template: ${rel}`);
}

// ── Secrets must not be committed ─────────────────────────────────────────────
const secretFiles = [
  'mobile/google-services.json',
  'mobile/store/google-play-service-account.json',
  '.env.production',
  'mobile/.env.production',
];
for (const rel of secretFiles) {
  if (existsSync(join(root, rel))) {
    warn(`${rel} exists locally — ensure it is gitignored and never committed`);
  }
}

function printAndExit() {
  if (warnings.length) {
    console.log('\nWarnings:');
    warnings.forEach((w) => console.log(`  ⚠ ${w}`));
  }
  if (errors.length) {
    console.error('\nEAS validation FAILED:');
    errors.forEach((e) => console.error(`  ✗ ${e}`));
    process.exit(1);
  }
  console.log('EAS config validation passed.');
  if (warnings.length) console.log(`  (${warnings.length} warning(s) — review before release)`);
  process.exit(0);
}

printAndExit();
