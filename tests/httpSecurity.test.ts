import { describe, expect, it } from 'vitest';
import express from 'express';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyHttpSecurity } from '../server/middleware/httpSecurity.js';
import { SOCKET_MAX_HTTP_BUFFER_SIZE } from '../server/constants/chatLimits.js';
import { requestApp } from './helpers/http.js';

describe('HTTP security headers (File 2 Phase 4)', () => {
  it('disables x-powered-by and sets frame / nosniff headers', async () => {
    const app = express();
    applyHttpSecurity(app);
    app.get('/ping', (_req, res) => res.json({ ok: true }));
    const res = await requestApp(app, 'GET', '/ping');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toMatch(/DENY|SAMEORIGIN/i);
  });

  it('wires helmet and a 1mb socket buffer into createAppServer', () => {
    const src = readFileSync(join(process.cwd(), 'server/index.ts'), 'utf8');
    expect(src).toMatch(/applyHttpSecurity\(app\)/);
    expect(src).toMatch(/maxHttpBufferSize:\s*SOCKET_MAX_HTTP_BUFFER_SIZE/);
    expect(SOCKET_MAX_HTTP_BUFFER_SIZE).toBe(1 * 1024 * 1024);
  });
});
