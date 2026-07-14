#!/usr/bin/env node
/**
 * Generate deploy/nginx/nginx.conf from template using API_DOMAIN from .env.production
 * Usage: node scripts/configure-nginx.mjs [--domain api.example.com]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const templatePath = join(root, 'deploy', 'nginx', 'nginx.conf.template');
const outPath = join(root, 'deploy', 'nginx', 'nginx.conf');
const envPath = join(root, '.env.production');

const args = process.argv.slice(2);
const domainIdx = args.indexOf('--domain');
let domain = domainIdx >= 0 ? args[domainIdx + 1] : null;

if (!domain && existsSync(envPath)) {
  const env = readFileSync(envPath, 'utf8');
  const m = env.match(/^API_DOMAIN=(.+)$/m) || env.match(/^APP_URL=https?:\/\/([^/\s]+)/m);
  if (m) domain = m[1].trim();
}

domain = domain || 'api.yourdomain.com';

if (!existsSync(templatePath)) {
  console.error('Missing deploy/nginx/nginx.conf.template');
  process.exit(1);
}

const template = readFileSync(templatePath, 'utf8');
const conf = template.replace(/\{\{API_DOMAIN\}\}/g, domain);
writeFileSync(outPath, conf, 'utf8');
console.log(`Wrote ${outPath} with server_name=${domain}`);
