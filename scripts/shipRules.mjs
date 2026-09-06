import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Master manifest — Phases 1–9 hardening artifacts. */
export const SHIP_ARTIFACTS = [
  ['Phase 1 — moduleRefs', 'server/utils/moduleRefs.ts'],
  ['Phase 1 — CI boot smoke', 'scripts/ci-boot-smoke.mjs'],
  ['Phase 2 — redisUrl', 'server/config/redisUrl.ts'],
  ['Phase 2 — validate-production-env', 'scripts/validate-production-env.mjs'],
  ['Phase 3 — secureCompare', 'server/utils/secureCompare.ts'],
  ['Phase 3 — validate-audit', 'scripts/validate-audit.mjs'],
  ['Phase 4 — verify-prod-bundle', 'scripts/verify-prod-bundle.mjs'],
  ['Phase 5 — redisAdapter', 'server/sockets/redisAdapter.ts'],
  ['Phase 6 — verify-launch', 'scripts/verify-launch.mjs'],
  ['Phase 6 — inline-api-smoke', 'scripts/inline-api-smoke.mjs'],
  ['Phase 7 — ciWorkflowRules', 'scripts/ciWorkflowRules.mjs'],
  ['Phase 7 — verify-release', 'scripts/verify-release.mjs'],
  ['Phase 8 — mobileReleaseRules', 'scripts/mobileReleaseRules.mjs'],
  ['Phase 8 — verify-mobile', 'scripts/verify-mobile.mjs'],
  ['Device — checklist', 'docs/DEVICE-TEST-CHECKLIST.md'],
  ['Device — readiness rules', 'scripts/deviceReadinessRules.mjs'],
  ['Phase 9 — shipRules', 'scripts/shipRules.mjs'],
  ['Phase 9 — verify-ship', 'scripts/verify-ship.mjs'],
  ['Infra — nginx template', 'deploy/nginx/nginx.conf.template'],
  ['Infra — SSL setup (sh)', 'scripts/setup-ssl.sh'],
  ['Infra — PM2 config', 'ecosystem.config.cjs'],
  ['Infra — prod compose', 'docker-compose.prod.yml'],
];

const FORBIDDEN_TRACKED = [
  { pattern: /^\.env\.production$/, reason: 'production secrets file' },
  { pattern: /^mobile\/\.env\.production$/, reason: 'mobile production env' },
  { pattern: /^mobile\/google-services\.json$/, reason: 'Firebase credentials' },
  { pattern: /^mobile\/store\/google-play-service-account\.json$/, reason: 'Play service account' },
  { pattern: /^deploy\/nginx\/certs\/.*\.pem$/, reason: 'TLS private material' },
  { pattern: /^dist\//, reason: 'build output should not be committed' },
  { pattern: /fcm-service-account\.json$/, reason: 'Firebase admin credentials' },
];

/** @returns {{ ok: boolean, errors: string[], warnings: string[] }} */
export function validateShipReadiness(options = {}) {
  const root = options.root || defaultRoot;
  const skipGit = options.skipGit === true;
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

  // ── Phase artifact manifest ─────────────────────────────────────────────────
  if (!options.skipManifest) {
    for (const [, rel] of SHIP_ARTIFACTS) {
      if (!exists(rel)) fail(`Missing ship artifact: ${rel}`);
    }
  }

  // ── Git hygiene — no secrets/build output tracked ───────────────────────────
  if (!skipGit) {
    try {
      const tracked = execSync('git ls-files', { cwd: root, encoding: 'utf8' })
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      for (const file of tracked) {
        for (const { pattern, reason } of FORBIDDEN_TRACKED) {
          if (pattern.test(file)) {
            fail(`Git tracks forbidden file (${reason}): ${file}`);
          }
        }
        if (file.endsWith('.env') && !file.endsWith('.example')) {
          fail(`Git tracks env file: ${file}`);
        }
      }

      if (tracked.some((f) => f === 'dist/server.cjs')) {
        fail('dist/server.cjs is tracked in git — remove from index');
      }
    } catch {
      warn('Git not available — skipped tracked-secrets check');
    }
  }

  // ── Nginx / HTTPS / WebSocket proxy ─────────────────────────────────────────
  const nginx = read('deploy/nginx/nginx.conf.template');
  if (nginx) {
    for (const needle of [
      '{{API_DOMAIN}}',
      'proxy_pass http://talkienest_app',
      'Upgrade $http_upgrade',
      'proxy_set_header Connection "upgrade"',
      'ssl_certificate',
      '/health',
      '/ready',
    ]) {
      if (!nginx.includes(needle)) fail(`nginx.conf.template missing: ${needle}`);
    }
  }

  for (const rel of ['scripts/setup-ssl.sh', 'scripts/setup-ssl.ps1', 'scripts/configure-nginx.mjs']) {
    if (!exists(rel)) fail(`Missing deploy script: ${rel}`);
  }

  if (!exists('deploy/nginx/certs/.gitkeep')) {
    warn('deploy/nginx/certs/.gitkeep missing — cert directory may not exist in fresh clone');
  }

  // ── PM2 + Docker production stack ───────────────────────────────────────────
  const pm2 = read('ecosystem.config.cjs');
  if (pm2) {
    if (!pm2.includes('dist/server.cjs')) fail('ecosystem.config.cjs must start dist/server.cjs');
    if (!pm2.includes('NODE_ENV')) fail('ecosystem.config.cjs must set NODE_ENV=production');
  }

  const compose = read('docker-compose.prod.yml');
  if (compose) {
    for (const needle of [
      'env_file:',
      '.env.production',
      'healthcheck:',
      'postgres:',
      'redis:',
      'requirepass',
    ]) {
      if (!compose.includes(needle)) fail(`docker-compose.prod.yml missing: ${needle}`);
    }
  }

  // ── Production env template completeness ───────────────────────────────────
  const envExample = read('.env.production.example');
  if (envExample) {
    for (const key of [
      'JWT_SECRET',
      'ADMIN_KEY',
      'POSTGRES_PASSWORD',
      'REDIS_PASSWORD',
      'REDIS_URL',
      'DATABASE_URL',
      'CORS_ORIGIN',
      'APP_URL',
    ]) {
      if (!envExample.includes(`${key}=`)) fail(`.env.production.example missing ${key}`);
    }
  }

  // ── Deploy scripts wired in package.json ─────────────────────────────────────
  const pkg = read('package.json');
  if (pkg) {
    for (const script of [
      'verify:ship',
      'verify:mobile',
      'verify:device',
      'verify:release',
      'verify:launch',
      'validate:ship',
      'dry-run:prod',
      'deploy:full',
      'docker:prod',
    ]) {
      if (!pkg.includes(`"${script}"`)) fail(`package.json missing script: ${script}`);
    }
  }

  // ── Server legal + monitoring hooks ───────────────────────────────────────────
  if (!exists('server/routes/legal.ts')) fail('server/routes/legal.ts missing (Play Store requirement)');
  if (!exists('server/logging/sentry.ts')) warn('server/logging/sentry.ts missing — optional monitoring');

  return { ok: errors.length === 0, errors, warnings };
}

export function checkShipManifest(options = {}) {
  const root = options.root || defaultRoot;
  const missing = SHIP_ARTIFACTS.filter(([, rel]) => !existsSync(join(root, rel))).map(([, rel]) => rel);
  return { ok: missing.length === 0, missing };
}

export function printShipResult({ ok, errors, warnings }, label = 'Ship readiness validation') {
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
  if (warnings.length) console.log(`  (${warnings.length} warning(s))`);
  return 0;
}
