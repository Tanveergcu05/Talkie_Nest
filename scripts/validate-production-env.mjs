#!/usr/bin/env node
/**
 * Validate .env.production before deploy — catches Redis password/URL mismatch and weak secrets.
 * Usage:
 *   node scripts/validate-production-env.mjs
 *   node scripts/validate-production-env.mjs --file .env.production.dryrun
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const fileIdx = args.indexOf('--file');
const envPath = join(root, fileIdx >= 0 ? args[fileIdx + 1] : '.env.production');

function resolveRedisUrl(rawUrl, password) {
  const url = (rawUrl || 'redis://localhost:6379').trim();
  const pwd = (password || '').trim();
  if (!pwd) return url;
  if (/^redis:\/\/[^/]*@/i.test(url)) return url;
  try {
    const parsed = new URL(url);
    if (parsed.password) return url;
    parsed.password = pwd;
    return parsed.toString().replace(/\/$/, '') || parsed.toString();
  } catch {
    const hostPart = url.replace(/^redis:\/\//i, '');
    return `redis://:${encodeURIComponent(pwd)}@${hostPart}`;
  }
}

function redisUrlNeedsPasswordInjection(rawUrl, password) {
  const pwd = (password || '').trim();
  if (!pwd) return false;
  return !/^redis:\/\/[^/]*@/i.test((rawUrl || '').trim());
}

const errors = [];
const warnings = [];

function parseEnv(content) {
  const out = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

if (!existsSync(envPath)) {
  console.error(`Production env validation FAILED: missing ${envPath}`);
  console.error('  Run: npm run env:generate -- --domain api.yourdomain.com');
  process.exit(1);
}

const env = parseEnv(readFileSync(envPath, 'utf8'));
const placeholders = /REPLACE_WITH|yourdomain|change-me|example\.com/i;

function checkSecret(name, minLen) {
  const val = env[name] || '';
  if (!val || val.length < minLen) {
    errors.push(`${name} must be at least ${minLen} characters`);
  } else if (placeholders.test(val)) {
    errors.push(`${name} still contains placeholder text — replace before deploy`);
  }
}

checkSecret('JWT_SECRET', 32);
checkSecret('ADMIN_KEY', 16);
checkSecret('DOCUMENT_ENCRYPTION_KEY', 32);
checkSecret('POSTGRES_PASSWORD', 8);

if (!env.CORS_ORIGIN || placeholders.test(env.CORS_ORIGIN)) {
  errors.push('CORS_ORIGIN must be set to your real HTTPS origin(s)');
}

const redisUrl = env.REDIS_URL || 'redis://redis:6379';
const redisPassword = env.REDIS_PASSWORD || '';

if (redisPassword && placeholders.test(redisPassword)) {
  errors.push('REDIS_PASSWORD still contains placeholder text');
}

if (redisUrlNeedsPasswordInjection(redisUrl, redisPassword)) {
  warnings.push(
    'REDIS_URL has no password but REDIS_PASSWORD is set — app auto-injects at runtime (OK)',
  );
}

const resolved = resolveRedisUrl(redisUrl, redisPassword);
if (redisPassword && !/^redis:\/\/[^/]*@/i.test(resolved)) {
  errors.push('Could not build authenticated REDIS_URL from REDIS_URL + REDIS_PASSWORD');
}

if (!env.DATABASE_URL || placeholders.test(env.DATABASE_URL)) {
  errors.push('DATABASE_URL must be set (and match POSTGRES_PASSWORD if using bundled Postgres)');
} else if (env.POSTGRES_PASSWORD && !env.DATABASE_URL.includes(env.POSTGRES_PASSWORD)) {
  warnings.push('DATABASE_URL password may not match POSTGRES_PASSWORD — verify manually');
}

if (warnings.length) {
  console.warn('Warnings:');
  warnings.forEach((w) => console.warn(`  ⚠ ${w}`));
}

if (errors.length) {
  console.error('Production env validation FAILED:');
  errors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}

console.log(`Production env validation passed (${envPath}).`);
if (redisPassword) {
  console.log(`  Redis: credentials will be used (${resolved.replace(/:[^:@/]+@/, ':***@')})`);
}
