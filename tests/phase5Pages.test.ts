/** Phase 5: the pages Google Play asks for, and what the production server gives away. */
import { readFileSync } from 'fs';
import express from 'express';
import type { AddressInfo } from 'net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import legalRoutes from '../server/routes/legal.js';

const app = express().use(legalRoutes);
const server = app.listen(0);
const get = (path: string) => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`);

describe('pages for Google Play', () => {
  beforeAll(() => new Promise<void>((resolve) => { if (server.listening) resolve(); else server.once('listening', resolve); }));
  afterAll(() => { server.close(); });

  it.each([
    ['/privacy-policy', 'Privacy Policy'],
    ['/terms-of-service', 'Terms of Service'],
    ['/delete-account', 'Without the app'],
    ['/child-safety', 'child safety contact'],
    ['/app-ads.txt', 'google.com, pub-5878879886685002, DIRECT, f08c47fec0942fa0'],
  ])('%s is there', async (path, text) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(text);
  });

  it('the advertising id on the page is the one in the app', () => {
    const id = /ca-app-pub-(\d+)~/.exec(readFileSync('mobile/app.config.ts', 'utf8'))![1];
    expect(readFileSync('server/routes/legal.ts', 'utf8')).toContain(`pub-${id}`);
  });
});

describe('production setup', () => {
  it('the public folder holds only the website', () => {
    expect(readFileSync('vite.config.ts', 'utf8')).toContain("outDir: 'dist/public'");
    expect(readFileSync('server/index.ts', 'utf8')).toContain("'dist', 'public'");
  });

  it('the server is reachable only through HTTPS from outside', () => {
    expect(readFileSync('docker-compose.prod.yml', 'utf8')).toContain("- '127.0.0.1:${APP_PORT:-3000}:3000'");
  });
});
