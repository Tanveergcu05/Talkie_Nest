#!/usr/bin/env node
/**
 * Shared docker compose args for production stack (.env.production drives all services).
 */
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function productionEnvFile(customPath) {
  const file = customPath || join(root, '.env.production');
  if (!existsSync(file)) {
    throw new Error(
      `Missing ${file}. Run: npm run env:generate -- --domain api.yourdomain.com`,
    );
  }
  return file;
}

/** argv for: docker compose --env-file .env.production -f docker-compose.prod.yml ... */
export function dockerProdComposeArgs(extraArgs = [], envFile) {
  const env = productionEnvFile(envFile);
  return ['compose', '--env-file', env, '-f', 'docker-compose.prod.yml', ...extraArgs];
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) {
  console.log(dockerProdComposeArgs(process.argv.slice(2)).join(' '));
}
