import { cpSync, mkdirSync } from 'fs';
import { join } from 'path';

const src = join(process.cwd(), 'server', 'db', 'migrations');
const dest = join(process.cwd(), 'dist', 'db', 'migrations');

mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log('Copied migrations to dist/db/migrations');
