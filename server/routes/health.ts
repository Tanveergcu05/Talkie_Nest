import { Router } from 'express';
import { env } from '../config/env.js';
import { useMemoryStore } from '../store/memory.js';
import { checkDatabaseHealth, checkRedisHealth } from '../db/health.js';
import { isServerReady } from '../logging/startup.js';
import { getSocketAdapterStatus } from '../sockets/redisAdapter.js';

const router = Router();

const DEPENDENCY_CHECK_TTL_MS = 2_000;
let dependencyCache: { at: number; result: { checks: Record<string, string>; healthy: boolean } } | null = null;
let dependencyInFlight: Promise<{ checks: Record<string, string>; healthy: boolean }> | null = null;

export function resetHealthCacheForTests(): void {
  dependencyCache = null;
  dependencyInFlight = null;
}

async function probeDependencies() {
  const checks: Record<string, string> = {
    server: 'ok',
    mode: useMemoryStore ? 'memory' : 'postgres+redis',
    environment: env.nodeEnv,
  };

  let healthy = true;

  if (useMemoryStore) {
    checks.database = 'unavailable';
    checks.redis = 'unavailable';
    checks.socketAdapter = 'disabled';
    if (env.nodeEnv === 'production') healthy = false;
  } else {
    try {
      await checkDatabaseHealth();
      checks.database = 'ok';
    } catch {
      checks.database = 'error';
      healthy = false;
    }

    try {
      const redisOk = await checkRedisHealth();
      checks.redis = redisOk ? 'ok' : 'error';
      if (!redisOk) healthy = false;
    } catch {
      checks.redis = 'error';
      healthy = false;
    }

    const adapterStatus = getSocketAdapterStatus();
    checks.socketAdapter = adapterStatus;
    if (adapterStatus === 'failed') healthy = false;
    if (
      env.nodeEnv === 'production'
      && env.socketRedisAdapter !== 'off'
      && adapterStatus !== 'redis'
    ) {
      healthy = false;
    }
  }

  try {
    const { isFirebaseAdminReady } = await import('../services/firebaseAdmin.js');
    const { getOtpProvider } = await import('../services/otpService.js');
    checks.otpProvider = getOtpProvider();
    checks.firebaseAdmin = isFirebaseAdminReady() ? 'ok' : 'not_configured';
  } catch {
    checks.firebaseAdmin = 'error';
  }

  return { checks, healthy };
}

async function dependencyChecks() {
  const now = Date.now();
  if (dependencyCache && now - dependencyCache.at < DEPENDENCY_CHECK_TTL_MS) {
    return dependencyCache.result;
  }
  if (dependencyInFlight) return dependencyInFlight;

  dependencyInFlight = probeDependencies()
    .then((result) => {
      dependencyCache = { at: Date.now(), result };
      return result;
    })
    .finally(() => {
      dependencyInFlight = null;
    });

  return dependencyInFlight;
}

async function healthPayload() {
  const { checks, healthy } = await dependencyChecks();
  return {
    status: healthy ? 'ok' : 'degraded',
    checks,
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    healthy,
  };
}

/** Liveness — process is running (no dependency checks). */
router.get('/live', (_req, res) => {
  res.status(200).json({
    status: 'alive',
    timestamp: new Date().toISOString(),
  });
});

/** Readiness — startup complete and dependencies available. */
router.get('/ready', async (_req, res) => {
  const { checks, healthy } = await dependencyChecks();
  const ready = isServerReady() && healthy;
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    startup: isServerReady() ? 'complete' : 'pending',
    checks,
    timestamp: new Date().toISOString(),
  });
});

router.get('/health', async (_req, res) => {
  const body = await healthPayload();
  res.status(body.healthy ? 200 : 503).json(body);
});

router.get('/api/health', async (_req, res) => {
  const body = await healthPayload();
  res.status(body.healthy ? 200 : 503).json(body);
});

export default router;
