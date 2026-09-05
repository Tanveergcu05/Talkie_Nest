import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Phase 10 — go-live / production QA automation artifacts. */
export const GO_LIVE_ARTIFACTS = [
  ['Phase 10 — productionQaRules', 'scripts/productionQaRules.mjs'],
  ['Phase 10 — validate-production-qa', 'scripts/validate-production-qa.mjs'],
  ['Phase 10 — verify-go-live', 'scripts/verify-go-live.mjs'],
  ['Phase 10 — validate-live-url', 'scripts/validate-live-url.mjs'],
  ['Docs — Phase 11 QA checklist', 'docs/PHASE11-PRODUCTION-QA-CHECKLIST.md'],
  ['Docs — Phase 12 deployment', 'docs/PHASE12-DEPLOYMENT.md'],
  ['Deploy — full production (sh)', 'scripts/deploy-full-production.sh'],
  ['Deploy — full production (ps1)', 'scripts/deploy-full-production.ps1'],
  ['Deploy — production (sh)', 'scripts/deploy-production.sh'],
  ['Backup — database (sh)', 'scripts/backup-database.sh'],
  ['Smoke — production tests', 'scripts/smoke-test-production.mjs'],
  ['Store — submit checklist', 'mobile/store/submit-checklist.md'],
  ['Store — Play listing', 'mobile/store/play-store-listing.md'],
];

const DEPLOY_SCRIPTS = [
  'scripts/deploy-production.sh',
  'scripts/deploy-production.ps1',
  'scripts/deploy-full-production.sh',
  'scripts/deploy-full-production.ps1',
];

/** @returns {{ ok: boolean, errors: string[], warnings: string[] }} */
export function validateProductionQa(options = {}) {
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
    for (const [, rel] of GO_LIVE_ARTIFACTS) {
      if (!exists(rel)) fail(`Missing go-live artifact: ${rel}`);
    }
  }

  // ── Deploy scripts use Phase 2 env-file pattern ─────────────────────────────
  for (const rel of DEPLOY_SCRIPTS) {
    const src = read(rel);
    if (!src) {
      fail(`Missing deploy script: ${rel}`);
      continue;
    }
    if (!src.includes('--env-file .env.production') && !src.includes("--env-file', '.env.production'")) {
      fail(`${rel} must use docker compose --env-file .env.production`);
    }
    if (!src.includes('smoke-test-production.mjs') && !src.includes('deploy-full')) {
      warn(`${rel} does not reference production smoke tests`);
    }
  }

  const dryRunSh = read('scripts/production-dry-run.sh');
  const dryRunPs1 = read('scripts/production-dry-run.ps1');
  for (const [name, src] of [['production-dry-run.sh', dryRunSh], ['production-dry-run.ps1', dryRunPs1]]) {
    if (!src) fail(`Missing ${name}`);
    else if (!src.includes('validate:qa')) {
      fail(`${name} must run validate:qa (Phase 10)`);
    }
  }

  // ── Env generator + production template ───────────────────────────────────
  const envGen = read('scripts/generate-production-env.mjs');
  if (envGen) {
    if (!envGen.includes('--domain')) fail('generate-production-env.mjs must support --domain');
    if (!envGen.includes('--force')) fail('generate-production-env.mjs must support --force');
  }

  const envExample = read('.env.production.example');
  if (envExample) {
    for (const key of [
      'GOOGLE_PLAY_SERVICE_ACCOUNT',
      'SENTRY_DSN',
      'FIREBASE_SERVICE_ACCOUNT',
      'GEMINI_API_KEY',
      'GOOGLE_PLAY_PACKAGE_NAME',
    ]) {
      if (!envExample.includes(key)) {
        warn(`.env.production.example should document ${key}`);
      }
    }
  }

  // ── Phase 11 / 12 docs reference current commands ───────────────────────────
  for (const rel of ['docs/PHASE11-PRODUCTION-QA-CHECKLIST.md', 'docs/PHASE12-DEPLOYMENT.md', 'docs/PRODUCTION-READINESS.md']) {
    const doc = read(rel);
    if (!doc) {
      fail(`Missing doc: ${rel}`);
      continue;
    }
    for (const cmd of ['verify:ship', 'verify:go-live', 'dry-run:prod', 'deploy:full']) {
      if (!doc.includes(cmd)) warn(`${rel} should mention ${cmd}`);
    }
  }

  // ── Play Store listing completeness ─────────────────────────────────────────
  const listing = read('mobile/store/play-store-listing.md');
  if (listing) {
    for (const section of ['Short Description', 'Full Description', 'Privacy Policy URL', 'Category', 'Contact Email']) {
      if (!listing.includes(section)) fail(`play-store-listing.md missing section: ${section}`);
    }
    if (listing.length < 400) warn('play-store-listing.md seems short for Play Console');
  }

  const checklist = read('mobile/store/submit-checklist.md');
  if (checklist) {
    for (const topic of ['Play Console', 'EAS', 'Production API', 'coins_500']) {
      if (!checklist.includes(topic) && !checklist.toLowerCase().includes(topic.toLowerCase())) {
        warn(`submit-checklist.md should mention: ${topic}`);
      }
    }
  }

  // ── Smoke test coverage ─────────────────────────────────────────────────────
  const smoke = read('scripts/smoke-test-production.mjs');
  if (smoke) {
    for (const section of ['Health endpoints', 'Legal pages', 'Auth + match', 'Socket.io']) {
      if (!smoke.includes(section)) fail(`smoke-test-production.mjs missing: ${section}`);
    }
  }

  // ── package.json go-live scripts ────────────────────────────────────────────
  const pkg = read('package.json');
  if (pkg) {
    for (const script of [
      'validate:qa',
      'verify:go-live',
      'smoke:test',
      'deploy:full',
      'backup:db',
      'env:generate',
    ]) {
      if (!pkg.includes(`"${script}"`)) fail(`package.json missing script: ${script}`);
    }
  }

  // ── Nginx configure + EAS prepare helpers ─────────────────────────────────
  for (const rel of ['scripts/configure-nginx.mjs', 'scripts/prepare-eas-production.ps1', 'scripts/docker-prod-compose.mjs']) {
    if (!exists(rel)) fail(`Missing go-live helper: ${rel}`);
  }

  return { ok: errors.length === 0, errors, warnings };
}

/** Run smoke-test-production.mjs against a live or local URL. */
export function runLiveSmoke(url, options = {}) {
  const root = options.root || defaultRoot;
  const script = join(root, 'scripts', 'smoke-test-production.mjs');
  if (!existsSync(script)) {
    return { ok: false, output: 'smoke-test-production.mjs missing' };
  }
  const result = spawnSync(process.execPath, [script, '--url', url], {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  const output = `${result.stdout || ''}${result.stderr || ''}`.trim();
  return { ok: result.status === 0, output, status: result.status ?? 1 };
}

export function checkGoLiveManifest(options = {}) {
  const root = options.root || defaultRoot;
  const missing = GO_LIVE_ARTIFACTS.filter(([, rel]) => !existsSync(join(root, rel))).map(([, rel]) => rel);
  return { ok: missing.length === 0, missing };
}

export function printQaResult({ ok, errors, warnings }, label = 'Production QA validation') {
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
  if (warnings.length) console.log(`  (${warnings.length} warning(s) — manual QA may still be required)`);
  return 0;
}
