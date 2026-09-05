import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runLiveSmoke } from './productionQaRules.mjs';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Phase 11 — production build dry run & QA checklist automation. */
export const DRY_RUN_ARTIFACTS = [
  ['Phase 11 — dryRunQaRules', 'scripts/dryRunQaRules.mjs'],
  ['Phase 11 — validate-production-dry-run', 'scripts/validate-production-dry-run.mjs'],
  ['Phase 11 — verify-production-dry-run', 'scripts/verify-production-dry-run.mjs'],
  ['Docs — Phase 11 QA checklist', 'docs/PHASE11-PRODUCTION-QA-CHECKLIST.md'],
  ['Dry run — Windows', 'scripts/production-dry-run.ps1'],
  ['Dry run — Linux/macOS', 'scripts/production-dry-run.sh'],
  ['Smoke — production tests', 'scripts/smoke-test-production.mjs'],
  ['Docker — prod compose helper', 'scripts/docker-prod-compose.mjs'],
  ['Env — root production example', '.env.production.example'],
  ['Env — mobile production example', 'mobile/.env.production.example'],
  ['Infra — prod compose', 'docker-compose.prod.yml'],
];

const PHASE11_SECTIONS = [
  'A. Pre-flight',
  'B. Server — Docker production stack',
  'C. HTTPS / Nginx',
  'D. EAS & Android build',
  'E. Core app flows',
  'F. Admin & security',
  'G. Play Store submit',
  'Phase 11 complete when',
];

const MOBILE_ENV_KEYS = [
  'EXPO_PUBLIC_API_URL',
  'EXPO_PUBLIC_PRIVACY_POLICY_URL',
  'EXPO_PUBLIC_TERMS_OF_SERVICE_URL',
  'EAS_PROJECT_ID',
];

const ROOT_ENV_KEYS = [
  'JWT_SECRET',
  'ADMIN_KEY',
  'POSTGRES_PASSWORD',
  'DATABASE_URL',
  'REDIS_URL',
  'APP_URL',
  'CORS_ORIGIN',
];

const SMOKE_PHASE11_MARKERS = [
  '/health',
  '/ready',
  '/api/health',
  '/privacy-policy',
  '/terms-of-service',
  'Health endpoints',
  'Legal pages',
  'Auth + match',
  'Socket.io',
];

/** @returns {{ ok: boolean, errors: string[], warnings: string[] }} */
export function validateDryRunQa(options = {}) {
  const root = options.root || defaultRoot;
  const errors = [];
  const warnings = [];

  const fail = (msg) => errors.push(msg);
  const warn = (msg) => warnings.push(msg);

  const read = (rel) => {
    if (options.readOverride) {
      const overridden = options.readOverride(rel);
      if (overridden !== null) return overridden;
    }
    const path = join(root, rel);
    if (!existsSync(path)) return null;
    return readFileSync(path, 'utf8');
  };

  const exists = (rel) => {
    if (options.readOverride) {
      const overridden = options.readOverride(rel);
      if (overridden !== null) return true;
    }
    return existsSync(join(root, rel));
  };

  if (!options.skipManifest) {
    for (const [, rel] of DRY_RUN_ARTIFACTS) {
      if (!exists(rel)) fail(`Missing dry-run artifact: ${rel}`);
    }
  }

  // ── Phase 11 checklist structure ────────────────────────────────────────────
  const phase11 = read('docs/PHASE11-PRODUCTION-QA-CHECKLIST.md');
  if (phase11) {
    for (const section of PHASE11_SECTIONS) {
      if (!phase11.includes(section)) fail(`PHASE11 checklist missing section: ${section}`);
    }
    for (const cmd of ['verify:dry-run', 'validate:dry-run', 'dry-run:prod', 'validate:production']) {
      if (!phase11.includes(cmd)) warn(`PHASE11 checklist should mention ${cmd}`);
    }
  }

  // ── Env templates (sections A1–A2) ──────────────────────────────────────────
  const mobileEnv = read('mobile/.env.production.example');
  if (mobileEnv) {
    for (const key of MOBILE_ENV_KEYS) {
      if (!mobileEnv.includes(key)) fail(`mobile/.env.production.example missing ${key}`);
    }
    if (mobileEnv.includes('http://') && !mobileEnv.includes('https://')) {
      warn('mobile/.env.production.example should use HTTPS API URLs in production');
    }
  }

  const rootEnv = read('.env.production.example');
  if (rootEnv) {
    for (const key of ROOT_ENV_KEYS) {
      if (!rootEnv.includes(key)) fail(`.env.production.example missing ${key}`);
    }
  }

  // ── Docker production stack (section B) ─────────────────────────────────────
  const compose = read('docker-compose.prod.yml');
  if (compose) {
    for (const svc of ['postgres:', 'redis:', 'app:']) {
      if (!compose.includes(svc)) fail(`docker-compose.prod.yml missing service ${svc}`);
    }
    if (!compose.includes('healthcheck:')) fail('docker-compose.prod.yml must define service healthchecks');
    if (!compose.includes('.env.production')) {
      fail('docker-compose.prod.yml must load .env.production');
    }
  }

  const composeHelper = read('scripts/docker-prod-compose.mjs');
  if (composeHelper && !composeHelper.includes('docker-compose.prod.yml')) {
    fail('docker-prod-compose.mjs must reference docker-compose.prod.yml');
  }

  // ── Dry-run scripts (full stack path) ───────────────────────────────────────
  for (const rel of ['scripts/production-dry-run.ps1', 'scripts/production-dry-run.sh']) {
    const src = read(rel);
    if (!src) {
      fail(`Missing ${rel}`);
      continue;
    }
    if (!src.includes('validate:dry-run')) fail(`${rel} must run validate:dry-run (Phase 11)`);
    if (!src.includes('validate:qa')) fail(`${rel} must run validate:qa (Phase 10)`);
    if (!src.includes('npm run build') && !src.includes('verify:prod-bundle')) {
      fail(`${rel} must build production bundle`);
    }
    if (!src.includes('smoke-test-production.mjs')) fail(`${rel} must run production smoke tests`);
    if (!src.includes('--env-file .env.production') && !src.includes("--env-file', '.env.production'")) {
      fail(`${rel} must use docker compose --env-file .env.production`);
    }
  }

  // ── Smoke test covers Phase 11 section B endpoints ──────────────────────────
  const smoke = read('scripts/smoke-test-production.mjs');
  if (smoke) {
    for (const marker of SMOKE_PHASE11_MARKERS) {
      if (!smoke.includes(marker)) fail(`smoke-test-production.mjs missing Phase 11 coverage: ${marker}`);
    }
  }

  // ── package.json dry-run commands ───────────────────────────────────────────
  const pkg = read('package.json');
  if (pkg) {
    for (const script of [
      'validate:dry-run',
      'verify:dry-run',
      'dry-run:prod',
      'dry-run:prod:sh',
      'docker:prod',
      'docker:prod:down',
      'validate:production',
      'validate:eas',
      'smoke:test',
      'mobile:eas:preview',
    ]) {
      if (!pkg.includes(`"${script}"`)) fail(`package.json missing script: ${script}`);
    }
  }

  // ── Cross-doc references ────────────────────────────────────────────────────
  for (const rel of ['docs/PRODUCTION-READINESS.md', 'docs/DEPLOYMENT.md', 'docs/PHASE12-DEPLOYMENT.md']) {
    const doc = read(rel);
    if (!doc) {
      warn(`Missing doc: ${rel}`);
      continue;
    }
    if (!doc.includes('dry-run:prod') && !doc.includes('validate:dry-run')) {
      warn(`${rel} should mention Phase 11 dry-run commands`);
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function checkDryRunManifest(options = {}) {
  const root = options.root || defaultRoot;
  const missing = DRY_RUN_ARTIFACTS.filter(([, rel]) => !existsSync(join(root, rel))).map(([, rel]) => rel);
  return { ok: missing.length === 0, missing };
}

export { runLiveSmoke };

export function printDryRunResult({ ok, errors, warnings }, label = 'Production dry-run validation') {
  if (warnings.length) {
    console.log('\nWarnings:');
    warnings.forEach((w) => console.log(`  ⚠ ${w}`));
  }
  if (!ok) {
    console.error(`\n${label} FAILED:`);
    errors.forEach((e) => console.error(`  ✗ ${e}`));
    return 1;
  }
  console.log(`${label} passed.`);
  if (warnings.length) console.log(`  (${warnings.length} warning(s) — manual device QA still required)`);
  return 0;
}
