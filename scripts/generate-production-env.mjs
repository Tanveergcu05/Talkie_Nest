#!/usr/bin/env node
/**
 * Generate .env.production from template with cryptographically random secrets.
 * Usage: node scripts/generate-production-env.mjs [--domain api.example.com] [--force]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(root, '.env.production');
const templatePath = join(root, '.env.production.example');

const args = process.argv.slice(2);
const force = args.includes('--force');
const domainIdx = args.indexOf('--domain');
const domain = domainIdx >= 0 ? args[domainIdx + 1] : 'api.yourdomain.com';

if (existsSync(outPath) && !force) {
  console.error('.env.production already exists. Use --force to overwrite.');
  process.exit(1);
}

if (!existsSync(templatePath)) {
  console.error('Missing .env.production.example');
  process.exit(1);
}

const jwt = randomBytes(48).toString('hex');
const admin = randomBytes(24).toString('hex');
const pgPass = randomBytes(24).toString('hex');
const redisPass = randomBytes(24).toString('hex');
const httpsUrl = domain.startsWith('http') ? domain : `https://${domain}`;

let content = readFileSync(templatePath, 'utf8');
content = content
  .replace(/REPLACE_WITH_64_CHAR_RANDOM_HEX/g, jwt)
  .replace(/REPLACE_WITH_32_CHAR_RANDOM_HEX/g, admin)
  .replace(/REPLACE_WITH_STRONG_DB_PASSWORD/g, pgPass)
  .replace(/REPLACE_WITH_STRONG_REDIS_PASSWORD/g, redisPass)
  .replace(/^DOCUMENT_ENCRYPTION_KEY=$/m, `DOCUMENT_ENCRYPTION_KEY=${randomBytes(32).toString('hex')}`)
  .replace(/api\.yourdomain\.com/g, domain.replace(/^https?:\/\//, ''))
  .replace(/https:\/\/api\.yourdomain\.com/g, httpsUrl);

// Wire Redis URL when password is set (optional — app also auto-injects REDIS_PASSWORD at runtime)
content = content.replace(
  /^REDIS_URL=redis:\/\/redis:6379$/m,
  `REDIS_URL=redis://:${redisPass}@redis:6379`,
);

writeFileSync(outPath, content, 'utf8');
console.log(`Created ${outPath}`);
console.log(`  API_DOMAIN / APP_URL → ${httpsUrl}`);
console.log('Edit GOOGLE_PLAY_SERVICE_ACCOUNT_PATH, GEMINI_API_KEY, SENTRY_DSN as needed.');
console.log('Never commit .env.production to git.');
