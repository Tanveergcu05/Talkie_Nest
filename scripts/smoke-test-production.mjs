#!/usr/bin/env node
/**
 * Production smoke tests — health, legal pages, auth, match, payments, chat API.
 * Usage:
 *   node scripts/smoke-test-production.mjs
 *   node scripts/smoke-test-production.mjs --url https://api.yourdomain.com
 */
const args = process.argv.slice(2);
const urlIdx = args.indexOf('--url');
const baseUrl = (urlIdx >= 0 ? args[urlIdx + 1] : process.env.SMOKE_TEST_URL || 'http://localhost:3000').replace(/\/$/, '');

const errors = [];
const passed = [];

function ok(name, detail = '') {
  passed.push({ name, detail });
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

async function fetchJson(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const text = await res.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { res, body };
}

async function testHealthEndpoints() {
  console.log('\n[1/6] Health endpoints');
  let healthBody = null;
  for (const path of ['/live', '/ready', '/health', '/api/health']) {
    try {
      const { res, body } = await fetchJson(path);
      if (path === '/live') {
        if (res.status === 200 && body?.status === 'alive') ok(path, 'liveness');
        else fail(path, `status ${res.status}`);
      } else if (res.status === 200 && (body?.healthy === true || body?.status === 'ready' || body?.status === 'ok')) {
        const detail = body?.checks
          ? `db=${body.checks.database}, redis=${body.checks.redis}, adapter=${body.checks.socketAdapter ?? 'n/a'}`
          : '';
        ok(path, detail);
        if (path === '/health') healthBody = body;
      } else {
        fail(path, `status ${res.status} body=${JSON.stringify(body).slice(0, 120)}`);
      }
    } catch (e) {
      fail(path, e.message);
    }
  }

  if (healthBody?.checks?.mode === 'postgres+redis') {
    const adapter = healthBody.checks.socketAdapter;
    if (adapter === 'redis') ok('Socket.IO Redis adapter', 'multi-instance ready');
    else if (adapter === 'disabled' && process.env.SOCKET_REDIS_ADAPTER === 'off') {
      ok('Socket.IO Redis adapter', 'explicitly disabled (single-node)');
    } else {
      fail('Socket.IO Redis adapter', `expected redis in postgres+redis mode, got ${adapter ?? 'missing'}`);
    }
  }
}

async function testLegalPages() {
  console.log('\n[2/6] Legal pages');
  for (const path of ['/privacy-policy', '/terms-of-service']) {
    try {
      const res = await fetch(`${baseUrl}${path}`);
      const html = await res.text();
      if (res.status === 200 && html.includes('<')) ok(path);
      else fail(path, `status ${res.status}`);
    } catch (e) {
      fail(path, e.message);
    }
  }
}

async function testAuthAndMatch() {
  console.log('\n[3/6] Auth + match API');
  const suffix = Date.now();
  try {
    const { res, body } = await fetchJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        displayName: `Smoke Test ${suffix}`,
        fullName: `Smoke Test ${suffix}`,
        gender: 'Male',
        age: 25,
        interests: ['Music'],
        password: smokePassword(suffix),
      }),
    });
    if (res.status !== 201 && res.status !== 200) {
      fail('POST /api/auth/register', `status ${res.status}: ${JSON.stringify(body)}`);
      return;
    }
    const token = body?.token;
    if (!token) { fail('POST /api/auth/register', 'no token'); return; }
    ok('POST /api/auth/register', `user ${body?.user?.userId ?? 'ok'}`);

    const auth = { Authorization: `Bearer ${token}` };
    const count = await fetchJson('/api/match/online-count');
    if (count.res.status === 200) ok('GET /api/match/online-count', `count=${count.body?.count ?? 0}`);
    else fail('GET /api/match/online-count', `status ${count.res.status}`);

    const push = await fetchJson('/api/auth/push-token', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ pushToken: `ExponentPushToken[smoke-test-${suffix}]` }),
    });
    if (push.res.status === 200) ok('POST /api/auth/push-token', 'push registration');
    else fail('POST /api/auth/push-token', `status ${push.res.status}`);
  } catch (e) {
    fail('auth/match flow', e.message);
  }
}

async function testPaymentsEndpoint() {
  console.log('\n[4/6] Payments API');
  try {
    const suffix = Date.now();
    const reg = await fetchJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        displayName: `Pay Smoke ${suffix}`,
        fullName: `Pay Smoke ${suffix}`,
        gender: 'Female',
        age: 22,
        interests: ['Gaming'],
        password: smokePassword(suffix),
      }),
    });
    const token = reg.body?.token;
    if (!token) { fail('verify-purchase auth', 'no token'); return; }

    const verify = await fetchJson('/api/coins/verify-purchase', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        productId: 'coins_500',
        purchaseToken: 'invalid-smoke-test-token',
        platform: 'android',
      }),
    });
    if ([400, 402, 403, 500, 502].includes(verify.res.status)) {
      ok('POST /api/coins/verify-purchase', `reachable (status ${verify.res.status})`);
    } else if (verify.res.status === 404) {
      fail('POST /api/coins/verify-purchase', 'endpoint missing');
    } else {
      ok('POST /api/coins/verify-purchase', `status ${verify.res.status}`);
    }

    const load = await fetchJson('/api/coins/load', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ amount: 100 }),
    });
    if (load.res.status === 403) ok('POST /api/coins/load blocked in production', 'expected 403');
    else if (load.res.status === 200) ok('POST /api/coins/load', 'dev mode only');
    else fail('POST /api/coins/load', `unexpected status ${load.res.status}`);
  } catch (e) {
    fail('payments', e.message);
  }
}

async function testChatApi() {
  console.log('\n[5/6] Chat API');
  try {
    const suffix = Date.now();
    const reg = await fetchJson('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        displayName: `Chat Smoke ${suffix}`,
        fullName: `Chat Smoke ${suffix}`,
        gender: 'Male',
        age: 24,
        interests: ['Sports'],
        password: smokePassword(suffix),
      }),
    });
    const token = reg.body?.token;
    if (!token) { fail('chat auth', 'no token'); return; }

    const respond = await fetchJson('/api/chat/respond', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: 'hello smoke test' }),
    });
    if (respond.res.status === 404) ok('POST /api/chat/respond', 'disabled in production (expected)');
    else if (respond.res.status === 200) ok('POST /api/chat/respond', 'dev AI respond');
    else ok('POST /api/chat/respond', `status ${respond.res.status}`);
  } catch (e) {
    fail('chat API', e.message);
  }
}

async function testSocketConnection() {
  console.log('\n[6/6] Socket.io (chat/match transport)');
  try {
    const res = await fetch(`${baseUrl}/socket.io/?EIO=4&transport=polling`);
    const text = await res.text();
    if (res.status === 200 && (text.includes('sid') || text.startsWith('0'))) {
      ok('Socket.io polling handshake', 'transport reachable');
    } else {
      fail('Socket.io polling handshake', `status ${res.status}`);
    }
  } catch (e) {
    fail('Socket.io connect', e.message);
  }
}

console.log(`=== TalkieNest Production Smoke Test ===\nBase URL: ${baseUrl}`);

await testHealthEndpoints();
await testLegalPages();
await testAuthAndMatch();
await testPaymentsEndpoint();
await testChatApi();
await testSocketConnection();

console.log(`\n--- Results: ${passed.length} passed, ${errors.length} failed ---`);
if (errors.length) {
  errors.forEach((e) => console.error(`  FAIL: ${e.name} — ${e.detail}`));
  process.exit(1);
}
console.log('All smoke tests passed.');
process.exit(0);
