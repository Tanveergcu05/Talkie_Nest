/**
 * Init + start portable PostgreSQL under .local-deps/pgsql (no admin required).
 * Usage: node scripts/start-portable-postgres.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, execFileSync } from 'child_process';
import net from 'net';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const pgsql = path.join(root, '.local-deps', 'pgsql');
const bin = path.join(pgsql, 'bin');
const dataDir = path.join(root, '.local-deps', 'pgdata');
const logFile = path.join(root, '.local-deps', 'postgres.log');
const postgresExe = path.join(bin, 'postgres.exe');
const initdbExe = path.join(bin, 'initdb.exe');
const createuserExe = path.join(bin, 'createuser.exe');
const createdbExe = path.join(bin, 'createdb.exe');
const psqlExe = path.join(bin, 'psql.exe');

function portOpen(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port }, () => {
      s.end();
      resolve(true);
    });
    s.on('error', () => resolve(false));
  });
}

function run(exe, args, env = {}) {
  execFileSync(exe, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
}

async function waitPort(port, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    if (await portOpen(port)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  if (!fs.existsSync(postgresExe)) {
    throw new Error(`Missing ${postgresExe}. Wait for binaries download/extract.`);
  }

  if (await portOpen(5432)) {
    console.log('PostgreSQL already on :5432');
  } else {
    if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
      fs.mkdirSync(dataDir, { recursive: true });
      console.log('Initializing portable Postgres data dir…');
      run(initdbExe, ['-D', dataDir, '-U', 'postgres', '-A', 'trust', '--locale=C', '--encoding=UTF8']);
    }

    console.log('Starting portable postgres…');
    const out = fs.openSync(logFile, 'a');
    const child = spawn(postgresExe, ['-D', dataDir, '-p', '5432'], {
      cwd: bin,
      detached: true,
      stdio: ['ignore', out, out],
      windowsHide: true,
    });
    child.unref();

    if (!(await waitPort(5432))) {
      throw new Error(`Postgres failed to start. See ${logFile}`);
    }
    console.log('PostgreSQL listening on :5432');
  }

  // Ensure role + database (trust auth locally)
  try {
    run(psqlExe, ['-U', 'postgres', '-h', '127.0.0.1', '-p', '5432', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c',
      "DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'talkienest') THEN CREATE ROLE talkienest LOGIN PASSWORD 'talkienest' SUPERUSER; END IF; END $$;"]);
  } catch {
    // ignore if already exists quirks
  }
  try {
    run(createdbExe, ['-U', 'postgres', '-h', '127.0.0.1', '-p', '5432', '-O', 'talkienest', 'talkienest']);
  } catch {
    console.log('Database talkienest already exists (ok)');
  }

  console.log('Ready: postgresql://talkienest:talkienest@localhost:5432/talkienest');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
