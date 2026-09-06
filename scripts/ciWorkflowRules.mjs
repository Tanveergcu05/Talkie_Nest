import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** @returns {{ ok: boolean, errors: string[] }} */
export function validateCiWorkflows(options = {}) {
  const base = options.root || defaultRoot;
  const readLocal = (rel) => {
    if (options.readOverride) {
      const overridden = options.readOverride(rel);
      if (overridden !== null) return overridden;
    }
    const path = join(base, rel);
    if (!existsSync(path)) return null;
    return readFileSync(path, 'utf8');
  };

  const errors = [];
  const ci = readLocal('.github/workflows/ci.yml');
  const deploy = readLocal('.github/workflows/deploy.yml');
  const dockerfile = readLocal('Dockerfile');
  const pkg = readLocal('package.json');

  if (!ci) errors.push('Missing .github/workflows/ci.yml');
  if (!deploy) errors.push('Missing .github/workflows/deploy.yml');
  if (!dockerfile) errors.push('Missing Dockerfile');
  if (!pkg) errors.push('Missing package.json');

  if (ci) {
    if (!/^on:/m.test(ci)) {
      errors.push('ci.yml must declare a top-level on: trigger');
    }
    if (!/node-version:\s*['"]22['"]/.test(ci)) {
      errors.push('ci.yml must use Node.js 22 (match package.json engines)');
    }
    for (const needle of ['validate:audit', 'verify:prod-bundle', 'verify:boot']) {
      if (!ci.includes(needle)) errors.push(`ci.yml must run ${needle}`);
    }
    if (!ci.includes('postgres:') || !ci.includes('redis:')) {
      errors.push('ci.yml must declare Postgres + Redis services for verify:boot');
    }
  }

  if (deploy) {
    if (!/node-version:\s*['"]22['"]/.test(deploy)) {
      errors.push('deploy.yml must use Node.js 22');
    }
    for (const needle of ['validate:audit', 'verify:prod-bundle', 'verify:boot']) {
      if (!deploy.includes(needle)) errors.push(`deploy.yml quality gate must run ${needle}`);
    }
    if (!deploy.includes('--env-file .env.production')) {
      errors.push('deploy.yml docker stack must use --env-file .env.production (Phase 2)');
    }
    if (!deploy.includes('validate-production-env.mjs')) {
      errors.push('deploy.yml must validate .env.production before docker up');
    }
    if (!deploy.includes('smoke-test-production.mjs')) {
      errors.push('deploy.yml must run production smoke tests');
    }
    if (!deploy.includes('did not become healthy')) {
      errors.push('deploy.yml docker smoke wait must fail if /health never becomes ready');
    }
    if (!deploy.includes('postgres:') || !deploy.includes('redis:')) {
      errors.push('deploy.yml quality gate must declare Postgres + Redis services');
    }
  }

  if (dockerfile) {
    if (!/node:22-alpine/.test(dockerfile)) {
      errors.push('Dockerfile must use node:22-alpine (match engines + CI)');
    }
    if (!/USER\s+talkienest/.test(dockerfile)) {
      errors.push('Dockerfile must run as non-root user talkienest');
    }
    if (!dockerfile.includes('dist/server.cjs')) {
      errors.push('Dockerfile CMD must start dist/server.cjs');
    }
    if (!/HEALTHCHECK/.test(dockerfile)) {
      errors.push('Dockerfile must define HEALTHCHECK');
    }
    if (!dockerfile.includes('npm ci --omit=dev')) {
      errors.push('Dockerfile runner stage must omit devDependencies');
    }
  }

  if (pkg) {
    const engines = pkg.match(/"node":\s*"([^"]+)"/);
    if (!engines || !engines[1].includes('22')) {
      errors.push('package.json engines.node should require Node 22+');
    }
    if (!pkg.includes('validate:workflows')) {
      errors.push('package.json must expose validate:workflows script');
    }
    if (!pkg.includes('verify:release')) {
      errors.push('package.json must expose verify:release script');
    }
    if (!pkg.includes('validate:mobile')) {
      errors.push('package.json must expose validate:mobile script');
    }
    if (!pkg.includes('verify:mobile')) {
      errors.push('package.json must expose verify:mobile script');
    }
    if (!pkg.includes('validate:device')) {
      errors.push('package.json must expose validate:device script');
    }
    if (!pkg.includes('verify:device')) {
      errors.push('package.json must expose verify:device script');
    }
    if (!pkg.includes('validate:ship')) {
      errors.push('package.json must expose validate:ship script');
    }
    if (!pkg.includes('verify:ship')) {
      errors.push('package.json must expose verify:ship script');
    }
    if (!pkg.includes('validate:qa')) {
      errors.push('package.json must expose validate:qa script');
    }
    if (!pkg.includes('verify:go-live')) {
      errors.push('package.json must expose verify:go-live script');
    }
    if (!pkg.includes('validate:dry-run')) {
      errors.push('package.json must expose validate:dry-run script');
    }
    if (!pkg.includes('verify:dry-run')) {
      errors.push('package.json must expose verify:dry-run script');
    }
    if (!pkg.includes('validate:deploy')) {
      errors.push('package.json must expose validate:deploy script');
    }
    if (!pkg.includes('verify:deploy')) {
      errors.push('package.json must expose verify:deploy script');
    }
  }

  if (ci && !ci.includes('validate:ship')) {
    errors.push('ci.yml must run validate:ship (Phase 9)');
  }

  if (ci && !ci.includes('validate:device')) {
    errors.push('ci.yml must run validate:device');
  }

  if (ci && !ci.includes('validate:qa')) {
    errors.push('ci.yml must run validate:qa (Phase 10)');
  }

  if (ci && !ci.includes('validate:dry-run')) {
    errors.push('ci.yml must run validate:dry-run (Phase 11)');
  }

  if (ci && !ci.includes('validate:deploy')) {
    errors.push('ci.yml must run validate:deploy (Phase 12)');
  }

  if (deploy && !deploy.includes('validate:ship')) {
    errors.push('deploy.yml quality gate must run validate:ship (Phase 9)');
  }

  if (deploy && !deploy.includes('validate:device')) {
    errors.push('deploy.yml quality gate must run validate:device');
  }

  if (deploy && !deploy.includes('validate:qa')) {
    errors.push('deploy.yml quality gate must run validate:qa (Phase 10)');
  }

  if (deploy && !deploy.includes('validate:dry-run')) {
    errors.push('deploy.yml quality gate must run validate:dry-run (Phase 11)');
  }

  if (deploy && !deploy.includes('validate:deploy')) {
    errors.push('deploy.yml quality gate must run validate:deploy (Phase 12)');
  }

  return { ok: errors.length === 0, errors };
}
