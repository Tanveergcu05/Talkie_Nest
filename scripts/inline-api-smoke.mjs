#!/usr/bin/env node
/**
 * Shared inline API smoke checks — used by ci-boot-smoke and smoke-test-production.
 */
export async function runInlineApiSmoke(baseUrl, options = {}) {
  const { production = false, health = null } = options;
  const errors = [];
  const passed = [];

  function ok(name, detail = '') {
    passed.push(name);
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
  }

  function fail(name, detail) {
    errors.push({ name, detail });
    console.error(`  ✗ ${name} — ${detail}`);
  }

  /** TalkieNest policy: 8–12 English letters + numbers, no symbols. */
  function smokePassword(suffix) {
    const digits = String(suffix).replace(/\D/g, '').slice(-4).padStart(4, '0');
    return `Pass${digits}`;
  }

  async function fetchJson(path, init = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init.headers },
    });
    const text = await res.text();
    let body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { res, body };
  }

  // Liveness + readiness
  for (const path of ['/live', '/ready']) {
    try {
      const { res, body } = await fetchJson(path);
      if (path === '/live' && res.status === 200 && body?.status === 'alive') {
        ok('GET /live');
      } else if (path === '/ready' && res.status === 200 && body?.status === 'ready') {
        ok('GET /ready');
      } else {
        fail(`GET ${path}`, `status ${res.status}`);
      }
    } catch (err) {
      fail(`GET ${path}`, err.message);
    }
  }

  // App config (public)
  try {
    const { res, body } = await fetchJson('/api/app/version');
    if (res.status === 200 && body && typeof body === 'object') ok('GET /api/app/version');
    else fail('GET /api/app/version', `status ${res.status}`);
  } catch (err) {
    fail('GET /api/app/version', err.message);
  }

  // Socket.IO transport
  try {
    const res = await fetch(`${baseUrl}/socket.io/?EIO=4&transport=polling`);
    const text = await res.text();
    if (res.status === 200 && (text.includes('sid') || text.startsWith('0'))) {
      ok('Socket.io polling handshake');
    } else {
      fail('Socket.io polling handshake', `status ${res.status}`);
    }
  } catch (err) {
    fail('Socket.io polling handshake', err.message);
  }

  // Production-specific checks from /health
  if (production && health?.checks) {
    const { mode, database, redis, socketAdapter } = health.checks;
    if (mode === 'postgres+redis' && database === 'ok' && redis === 'ok') {
      ok('Postgres + Redis mode', `socketAdapter=${socketAdapter ?? 'unknown'}`);
      if (socketAdapter !== 'redis') {
        fail('Socket.IO Redis adapter', `expected redis, got ${socketAdapter ?? 'missing'}`);
      }
    }
  }

  // Auth + match when postgres is available (production boot)
  if (production && health?.checks?.database === 'ok') {
    const suffix = Date.now();
    try {
      const { res, body } = await fetchJson('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: `LaunchGate ${suffix}`,
          displayName: `LaunchGate ${suffix}`,
          gender: 'Male',
          age: 25,
          interests: ['Music'],
          password: smokePassword(suffix),
        }),
      });
      if ((res.status === 200 || res.status === 201) && body?.token) {
        ok('POST /api/auth/register');
        const count = await fetchJson('/api/match/online-count', {
          headers: { Authorization: `Bearer ${body.token}` },
        });
        if (count.res.status === 200) ok('GET /api/match/online-count');
        else fail('GET /api/match/online-count', `status ${count.res.status}`);
      } else {
        fail('POST /api/auth/register', `status ${res.status}`);
      }
    } catch (err) {
      fail('Auth + match flow', err.message);
    }
  }

  return { passed, errors };
}
