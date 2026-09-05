import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runLiveSmoke } from './productionQaRules.mjs';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Phase 12 — final deployment automation artifacts. */
export const DEPLOY_ARTIFACTS = [
  ['Phase 12 — deployQaRules', 'scripts/deployQaRules.mjs'],
  ['Phase 12 — validate-production-deploy', 'scripts/validate-production-deploy.mjs'],
  ['Phase 12 — verify-production-deploy', 'scripts/verify-production-deploy.mjs'],
  ['Docs — Phase 12 deployment', 'docs/PHASE12-DEPLOYMENT.md'],
  ['Deploy — full production (sh)', 'scripts/deploy-full-production.sh'],
  ['Deploy — full production (ps1)', 'scripts/deploy-full-production.ps1'],
  ['Deploy — production (sh)', 'scripts/deploy-production.sh'],
  ['Deploy — production (ps1)', 'scripts/deploy-production.ps1'],
  ['SSL — setup (sh)', 'scripts/setup-ssl.sh'],
  ['Nginx — configure', 'scripts/configure-nginx.mjs'],
  ['Env — generate production', 'scripts/generate-production-env.mjs'],
  ['Backup — database (sh)', 'scripts/backup-database.sh'],
  ['CI — deploy workflow', '.github/workflows/deploy.yml'],
  ['Store — submit checklist', 'mobile/store/submit-checklist.md'],
];

const DEPLOY_SCRIPTS = [
  'scripts/deploy-full-production.sh',
  'scripts/deploy-full-production.ps1',
  'scripts/deploy-production.sh',
  'scripts/deploy-production.ps1',
];

const PHASE12_SECTIONS = [
  'Step 1 — Cloud Server',
  'Step 2 — PostgreSQL + Redis',
  'Step 3 — Domain + HTTPS',
  'Step 4 — Server Deploy',
  'Step 5 — Database Migrations',
  'Step 6 — Health Endpoint',
  'Step 7 — Mobile Production API',
  'Step 8 — EAS Signed AAB',
  'Step 9 — Play Store Internal Testing',
  'Step 10 — Payment + Push + Chat',
  'Step 11 — Production Release',
  'What You Must Provide',
  'CI/CD',
];

/** @returns {{ ok: boolean, errors: string[], warnings: string[] }} */
export function validateDeployQa(options = {}) {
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
    for (const [, rel] of DEPLOY_ARTIFACTS) {
      if (!exists(rel)) fail(`Missing deploy artifact: ${rel}`);
    }
  }

  // ── Phase 12 deployment guide structure ─────────────────────────────────────
  const phase12 = read('docs/PHASE12-DEPLOYMENT.md');
  if (phase12) {
    for (const section of PHASE12_SECTIONS) {
      if (!phase12.includes(section)) fail(`PHASE12 deployment doc missing: ${section}`);
    }
    for (const cmd of ['verify:deploy', 'validate:deploy', 'deploy:full', 'smoke:test:prod']) {
      if (!phase12.includes(cmd)) warn(`PHASE12 doc should mention ${cmd}`);
    }
  }

  // ── Deploy scripts (server launch path) ─────────────────────────────────────
  for (const rel of DEPLOY_SCRIPTS) {
    const src = read(rel);
    if (!src) {
      fail(`Missing deploy script: ${rel}`);
      continue;
    }
    if (!src.includes('--env-file .env.production') && !src.includes("--env-file', '.env.production'")) {
      fail(`${rel} must use docker compose --env-file .env.production`);
    }
    if (!src.includes('smoke-test-production.mjs')) {
      fail(`${rel} must run production smoke tests after deploy`);
    }
    if (!src.includes('docker-compose.prod.yml')) {
      fail(`${rel} must reference docker-compose.prod.yml`);
    }
  }

  const fullDeploySh = read('scripts/deploy-full-production.sh');
  const fullDeployPs1 = read('scripts/deploy-full-production.ps1');
  for (const [name, src] of [['deploy-full-production.sh', fullDeploySh], ['deploy-full-production.ps1', fullDeployPs1]]) {
    if (!src) continue;
    if (!src.includes('validate:production') && !src.includes('validate:deploy')) {
      fail(`${name} must validate production config before deploy`);
    }
    if (!src.includes('configure-nginx.mjs')) {
      warn(`${name} should configure nginx when API_DOMAIN is set`);
    }
  }

  // ── SSL + Nginx (Step 3) ───────────────────────────────────────────────────
  const ssl = read('scripts/setup-ssl.sh');
  if (ssl) {
    for (const needle of ['certbot', 'fullchain.pem', 'privkey.pem', 'configure-nginx.mjs']) {
      if (!ssl.includes(needle)) fail(`setup-ssl.sh missing: ${needle}`);
    }
  }

  const nginxCfg = read('scripts/configure-nginx.mjs');
  if (nginxCfg && !nginxCfg.includes('nginx.conf.template')) {
    fail('configure-nginx.mjs must read deploy/nginx/nginx.conf.template');
  }

  const nginxTemplate = read('deploy/nginx/nginx.conf.template');
  if (nginxTemplate) {
    if (!nginxTemplate.includes('{{API_DOMAIN}}')) fail('nginx.conf.template missing {{API_DOMAIN}} placeholder');
    if (!/Upgrade/i.test(nginxTemplate)) fail('nginx.conf.template must proxy WebSocket Upgrade headers');
  }

  // ── Env generator (Step 2) ──────────────────────────────────────────────────
  const envGen = read('scripts/generate-production-env.mjs');
  if (envGen) {
    if (!envGen.includes('--domain')) fail('generate-production-env.mjs must support --domain');
    if (!envGen.includes('--force')) fail('generate-production-env.mjs must support --force');
    if (!envGen.includes('API_DOMAIN')) warn('generate-production-env.mjs should set API_DOMAIN');
  }

  // ── Database backup (Step 4) ────────────────────────────────────────────────
  for (const rel of ['scripts/backup-database.sh', 'scripts/backup-database.ps1']) {
    const src = read(rel);
    if (!src) {
      fail(`Missing backup script: ${rel}`);
      continue;
    }
    if (!src.includes('pg_dump')) fail(`${rel} must run pg_dump`);
    if (!src.includes('docker-compose.prod.yml')) fail(`${rel} must use docker-compose.prod.yml`);
    if (!src.includes('--env-file')) fail(`${rel} must use docker compose --env-file .env.production`);
  }

  // ── CI/CD deploy workflow ───────────────────────────────────────────────────
  const deployWorkflow = read('.github/workflows/deploy.yml');
  if (deployWorkflow) {
    for (const needle of [
      'docker-stack-smoke',
      'generate-production-env.mjs',
      'smoke-test-production.mjs',
      'validate:dry-run',
    ]) {
      if (!deployWorkflow.includes(needle)) fail(`deploy.yml missing: ${needle}`);
    }
    if (!deployWorkflow.includes('validate:deploy')) {
      fail('deploy.yml quality gate must run validate:deploy (Phase 12)');
    }
  }

  // ── Dry-run scripts reference deploy validation ─────────────────────────────
  for (const rel of ['scripts/production-dry-run.ps1', 'scripts/production-dry-run.sh']) {
    const src = read(rel);
    if (src && !src.includes('validate:deploy')) {
      fail(`${rel} must run validate:deploy (Phase 12)`);
    }
  }

  // ── package.json deploy commands ────────────────────────────────────────────
  const pkg = read('package.json');
  if (pkg) {
    for (const script of [
      'validate:deploy',
      'verify:deploy',
      'deploy:full',
      'deploy:full:sh',
      'deploy:prod',
      'deploy:prod:sh',
      'ssl:setup:sh',
      'backup:db:sh',
      'env:generate',
      'nginx:configure',
      'docker:prod:nginx',
      'smoke:test:prod',
      'mobile:eas:submit',
    ]) {
      if (!pkg.includes(`"${script}"`)) fail(`package.json missing script: ${script}`);
    }
  }

  // ── Cross-doc references ────────────────────────────────────────────────────
  for (const rel of ['docs/PRODUCTION-READINESS.md', 'docs/DEPLOYMENT.md']) {
    const doc = read(rel);
    if (!doc) {
      warn(`Missing doc: ${rel}`);
      continue;
    }
    if (!doc.includes('PHASE12') && !doc.includes('verify:deploy')) {
      warn(`${rel} should reference Phase 12 deployment commands`);
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function checkDeployManifest(options = {}) {
  const root = options.root || defaultRoot;
  const missing = DEPLOY_ARTIFACTS.filter(([, rel]) => !existsSync(join(root, rel))).map(([, rel]) => rel);
  return { ok: missing.length === 0, missing };
}

export { runLiveSmoke };

export function printDeployResult({ ok, errors, warnings }, label = 'Production deploy validation') {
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
  if (warnings.length) console.log(`  (${warnings.length} warning(s) — VPS credentials + DNS still required)`);
  return 0;
}
