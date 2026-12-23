#!/usr/bin/env node
/**
 * Boot the production bundle and hit /health — catches import.meta / CJS bundle crashes.
 *
 * Usage:
 *   npm run build && npm run verify:bundle     # local (memory fallback OK)
 *   npm run build && npm run verify:boot       # production (needs Postgres + Redis)
 *
 * Production mode always runs inline API smoke after /health (Phase 6).
 */
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { runInlineApiSmoke } from './inline-api-smoke.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const bundle = path.join(root, 'dist', 'server.cjs');
const devMode = process.argv.includes('--dev');
const port = process.env.BOOT_SMOKE_PORT || '3099';
const baseUrl = `http://127.0.0.1:${port}`;

const env = {
  ...process.env,
  NODE_ENV: devMode ? 'development' : 'production',
  PORT: port,
  JWT_SECRET: process.env.JWT_SECRET || 'ci-jwt-secret-minimum-32-characters-long',
  DOCUMENT_ENCRYPTION_KEY: process.env.DOCUMENT_ENCRYPTION_KEY || 'ci-document-key-minimum-32-characters',
  ADMIN_KEY: process.env.ADMIN_KEY || 'ci-admin-key-min-16-chars',
};

if (!devMode) {
  env.CORS_ORIGIN = process.env.CORS_ORIGIN || `http://127.0.0.1:${port}`;
  env.DATABASE_URL =
    process.env.DATABASE_URL || 'postgresql://talkienest:talkienest@localhost:5432/talkienest';
  env.REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function waitForHealth(maxMs = 30_000) {
  const started = Date.now();
  return (async () => {
    while (Date.now() - started < maxMs) {
      try {
        const res = await fetch(`${baseUrl}/health`);
        if (res.ok) {
          return res.json();
        }
      } catch {
        // server still starting
      }
      await sleep(500);
    }
    throw new Error(`Timed out waiting for ${baseUrl}/health`);
  })();
}

const child = spawn(process.execPath, [bundle], {
  cwd: root,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stdout = '';
let stderr = '';
child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });

let exitCode = null;
// code is null when a signal ended the server.
child.on('exit', (code) => { exitCode = code ?? 1; });

try {
  if (stderr.includes('ERR_INVALID_ARG_TYPE') || stdout.includes('ERR_INVALID_ARG_TYPE')) {
    throw new Error('Bundle crashed with ERR_INVALID_ARG_TYPE (import.meta.url / CJS bug)');
  }

  const health = await Promise.race([
    waitForHealth(),
    (async () => {
      while (exitCode === null) await sleep(200);
      if (exitCode !== 0) {
        throw new Error(`Server exited early with code ${exitCode}`);
      }
      return null;
    })(),
  ]);

  if (!health) {
    throw new Error('Server exited before /health responded');
  }

  console.log(`✓ ${devMode ? 'Development' : 'Production'} bundle booted successfully`);
  console.log(`✓ GET /health → ${JSON.stringify(health)}`);

  if (!devMode) {
    const adapter = health?.checks?.socketAdapter;
    if (adapter !== 'redis') {
      throw new Error(
        `Expected checks.socketAdapter=redis in production boot (got ${adapter ?? 'missing'})`,
      );
    }
    console.log('✓ Socket.IO Redis adapter active');

    console.log('Running inline API smoke (Phase 6)...');
    const smoke = await runInlineApiSmoke(baseUrl, { production: true, health });
    if (smoke.errors.length) {
      throw new Error(`Inline API smoke failed (${smoke.errors.length} checks)`);
    }
    console.log(`✓ Inline API smoke passed (${smoke.passed.length} checks)`);
  }

  if (devMode) {
    console.log('  (Used NODE_ENV=development — Postgres/Redis optional)');
  }
  process.exitCode = 0;
} catch (err) {
  console.error(`✗ Boot smoke test failed (${devMode ? 'dev' : 'production'} mode)`);
  console.error(String(err?.message || err));
  if (!devMode) {
    console.error('  Tip: start Postgres + Redis (npm run docker:up) or run: npm run verify:bundle');
  }
  if (stdout) console.error('--- stdout ---\n', stdout.trim());
  if (stderr) console.error('--- stderr ---\n', stderr.trim());
  process.exitCode = 1;
} finally {
  if (child.exitCode === null) {
    child.kill('SIGTERM');
    await sleep(300);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
}
