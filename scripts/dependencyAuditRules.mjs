/**
 * Dependency classification gates for the production Docker image.
 * Frontend/build packages must not ship in `npm ci --omit=dev`.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Packages required at runtime by dist/server.cjs (`esbuild --packages=external`). */
export const PROD_RUNTIME_DEPENDENCIES = [
  '@google/genai',
  '@sentry/node',
  '@socket.io/redis-adapter',
  'cors',
  'dotenv',
  'express',
  'express-rate-limit',
  'firebase-admin',
  'googleapis',
  'ioredis',
  'jsonwebtoken',
  'pg',
  'pino',
  'pino-http',
  'socket.io',
];

/** Used to build web/admin static assets — never needed in the runner image. */
export const FRONTEND_BUILD_DEPENDENCIES = [
  '@tailwindcss/vite',
  '@vitejs/plugin-react',
  'lucide-react',
  'react',
  'react-dom',
  'vite',
];

/** Confirmed unused; must not re-enter package.json. */
export const FORBIDDEN_UNUSED_DEPENDENCIES = ['motion', 'autoprefixer'];

const SOCKET_IO_PARSER_PIN = '4.2.7';

function parseJson(raw, label, errors) {
  if (!raw) {
    errors.push(`Missing ${label}`);
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    errors.push(`${label} is not valid JSON`);
    return null;
  }
}

function sorted(list) {
  return [...list].sort();
}

function sameSet(a, b) {
  const as = sorted(a);
  const bs = sorted(b);
  return as.length === bs.length && as.every((v, i) => v === bs[i]);
}

/** @returns {{ ok: boolean, errors: string[] }} */
export function validateDependencyAudit(options = {}) {
  const root = options.root || defaultRoot;
  const errors = [];

  const read = (rel) => {
    if (options.readOverride) {
      const overridden = options.readOverride(rel);
      if (overridden !== null) return overridden;
    }
    const path = join(root, rel);
    if (!existsSync(path)) return null;
    return readFileSync(path, 'utf8');
  };

  const pkg = parseJson(read('package.json'), 'package.json', errors);
  const mobilePkg = parseJson(read('mobile/package.json'), 'mobile/package.json', errors);
  const dockerfile = read('Dockerfile');

  if (!dockerfile) {
    errors.push('Missing Dockerfile');
  } else if (!dockerfile.includes('npm ci --omit=dev')) {
    errors.push('Dockerfile runner stage must omit devDependencies');
  }

  if (pkg) {
    const deps = Object.keys(pkg.dependencies || {});
    const devDeps = Object.keys(pkg.devDependencies || {});
    const depSet = new Set(deps);
    const devSet = new Set(devDeps);

    if (!sameSet(deps, PROD_RUNTIME_DEPENDENCIES)) {
      const extra = deps.filter((n) => !PROD_RUNTIME_DEPENDENCIES.includes(n));
      const missing = PROD_RUNTIME_DEPENDENCIES.filter((n) => !depSet.has(n));
      if (extra.length) errors.push(`production dependencies must not include: ${extra.join(', ')}`);
      if (missing.length) errors.push(`production dependencies missing runtime packages: ${missing.join(', ')}`);
    }

    for (const name of FRONTEND_BUILD_DEPENDENCIES) {
      if (depSet.has(name)) {
        errors.push(`${name} is a frontend/build package and must live in devDependencies (Docker omits them)`);
      }
      if (!devSet.has(name)) {
        errors.push(`${name} must be listed in devDependencies`);
      }
    }

    for (const name of FORBIDDEN_UNUSED_DEPENDENCIES) {
      if (depSet.has(name) || devSet.has(name)) {
        errors.push(`${name} is unused and must not be a direct dependency`);
      }
    }

    if (devSet.has('@types/pino-http')) {
      errors.push('@types/pino-http is unused — pino-http ships its own types');
    }

    const parserPin = pkg.overrides?.['socket.io-parser'];
    if (parserPin !== SOCKET_IO_PARSER_PIN) {
      errors.push(`root overrides.socket.io-parser must pin ${SOCKET_IO_PARSER_PIN} (GHSA-2m8v-j782-fhvr)`);
    }
  }

  if (mobilePkg) {
    const mobileDeps = mobilePkg.dependencies || {};
    if (Object.prototype.hasOwnProperty.call(mobileDeps, '@expo/schema-utils')) {
      errors.push('@expo/schema-utils is unused as a direct mobile dependency (already pulled by Expo modules)');
    }
    const parserPin = mobilePkg.overrides?.['socket.io-parser'];
    if (parserPin !== SOCKET_IO_PARSER_PIN) {
      errors.push(`mobile overrides.socket.io-parser must pin ${SOCKET_IO_PARSER_PIN} (GHSA-2m8v-j782-fhvr)`);
    }
  }

  return { ok: errors.length === 0, errors };
}
