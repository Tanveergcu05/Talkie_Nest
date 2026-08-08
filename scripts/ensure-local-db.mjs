/**
 * Start local Redis (Windows) and verify PostgreSQL for real DB testing.
 *
 * Usage: node scripts/ensure-local-db.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, execSync } from 'child_process';
import https from 'https';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const deps = path.join(root, '.local-deps');
const redisDir = path.join(deps, 'redis');
const redisZip = path.join(deps, 'Redis-x64-5.0.14.1.zip');
const REDIS_URL = 'https://github.com/tporadowski/redis/releases/download/v5.0.14.1/Redis-x64-5.0.14.1.zip';

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        try { fs.unlinkSync(dest); } catch { /* ignore */ }
        downloadFile(res.headers.location, dest).then(resolve).catch(reject);
        return;
      }
      if (res.statusCode !== 200) {
        reject(new Error(`Download failed ${res.statusCode} ${url}`));
        return;
      }
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve()));
    });
    req.on('error', reject);
  });
}

function portOpen(port) {
  try {
    const out = execSync(
      `powershell -NoProfile -Command "if ((Test-NetConnection localhost -Port ${port} -WarningAction SilentlyContinue).TcpTestSucceeded) { 'yes' } else { 'no' }"`,
      { encoding: 'utf8' },
    ).trim();
    return out === 'yes';
  } catch {
    return false;
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function ensureRedis() {
  if (portOpen(6379)) {
    console.log('Redis already listening on :6379');
    return;
  }
  ensureDir(deps);
  const serverExe = path.join(redisDir, 'redis-server.exe');
  if (!fs.existsSync(serverExe)) {
    console.log('Downloading Redis for Windows…');
    if (!fs.existsSync(redisZip) || fs.statSync(redisZip).size < 1000) {
      await downloadFile(REDIS_URL, redisZip);
    }
    execSync(
      `powershell -NoProfile -Command "Expand-Archive -LiteralPath '${redisZip}' -DestinationPath '${redisDir}' -Force"`,
      { stdio: 'inherit' },
    );
  }
  if (!fs.existsSync(serverExe)) {
    throw new Error('redis-server.exe not found after extract');
  }
  console.log('Starting redis-server…');
  const child = spawn(serverExe, ['--port', '6379'], {
    cwd: redisDir,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  for (let i = 0; i < 20; i += 1) {
    await sleep(500);
    if (portOpen(6379)) {
      console.log('Redis OK on :6379');
      return;
    }
  }
  throw new Error('Redis did not start on :6379');
}

async function checkPostgres() {
  if (!portOpen(5432)) {
    console.log('PostgreSQL is NOT running on :5432');
    console.log('Start portable DB: node scripts/start-portable-postgres.mjs');
    console.log('Or Docker: npm run docker:up');
    return false;
  }
  console.log('PostgreSQL port :5432 is open');
  try {
    const pg = await import('pg');
    const { env } = await import('../server/config/env.ts').catch(async () => {
      // When executed via plain node without TS loader, use DATABASE_URL from process
      return { env: { databaseUrl: process.env.DATABASE_URL } };
    });
    const url = env?.databaseUrl || process.env.DATABASE_URL
      || 'postgresql://talkienest:talkienest@localhost:5432/talkienest';
    const client = new pg.default.Client({ connectionString: url });
    await client.connect();
    await client.query('SELECT 1 AS ok');
    await client.end();
    console.log('PostgreSQL query OK');
    return true;
  } catch (err) {
    console.error('PostgreSQL query failed:', err instanceof Error ? err.message : err);
    return false;
  }
}

async function main() {
  ensureDir(deps);
  await ensureRedis();
  const pgOk = await checkPostgres();
  if (!pgOk) {
    process.exitCode = 2;
    return;
  }
  console.log('Running migrations…');
  execSync('npx tsx server/db/migrate.ts', { cwd: root, stdio: 'inherit' });
  console.log('Local DB ready.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
