import { describe, it, expect, beforeAll } from 'vitest';
import express from 'express';
import healthRoutes from '../server/routes/health.js';
import legalRoutes from '../server/routes/legal.js';
import { setUseMemoryStoreForTests } from '../server/store/memory.js';
import { markServerReady } from '../server/logging/startup.js';
import { requestApp } from './helpers/http.js';

function createTestApp() {
  const app = express();
  app.use(healthRoutes);
  app.use(legalRoutes);
  return app;
}

beforeAll(() => {
  setUseMemoryStoreForTests(true);
  markServerReady();
});

describe('health routes', () => {
  const app = createTestApp();

  it('GET /live returns alive', async () => {
    const res = await requestApp<{ status: string }>(app, 'GET', '/live');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('alive');
  });

  it('GET /health returns ok in memory dev mode', async () => {
    const res = await requestApp<{ status: string; healthy: boolean; checks: Record<string, string> }>(app, 'GET', '/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.healthy).toBe(true);
    expect(res.body.checks.socketAdapter).toBe('disabled');
  });

  it('GET /api/health includes healthy flag', async () => {
    const res = await requestApp<{ status: string; healthy: boolean }>(app, 'GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.body.healthy).toBe(true);
  });

  it('GET /ready returns ready after startup', async () => {
    const res = await requestApp<{ status: string }>(app, 'GET', '/ready');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
  });
});

describe('legal routes', () => {
  const app = createTestApp();

  it('GET /privacy-policy returns HTML', async () => {
    const res = await requestApp<string>(app, 'GET', '/privacy-policy');
    expect(res.status).toBe(200);
    expect(String(res.body)).toContain('Privacy Policy');
    expect(String(res.body)).toContain('Account Deletion');
  });

  it('GET /terms-of-service returns HTML', async () => {
    const res = await requestApp<string>(app, 'GET', '/terms-of-service');
    expect(res.status).toBe(200);
    expect(String(res.body)).toContain('Terms of Service');
  });
});
