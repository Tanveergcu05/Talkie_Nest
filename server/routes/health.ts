import { Router } from 'express';
import { env } from '../config/env.js';
import { useMemoryStore } from '../store/memory.js';
import { checkDatabaseHealth, checkRedisHealth } from '../db/health.js';

const router = Router();

async function healthPayload() {
  const checks: Record<string, string> = {
    server: 'ok',
    mode: useMemoryStore ? 'memory' : 'postgres+redis',
    environment: env.nodeEnv,
  };

  let healthy = true;

  if (useMemoryStore) {
    checks.database = 'unavailable';
    checks.redis = 'unavailable';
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
  }

  return {
    status: healthy ? 'ok' : 'degraded',
    checks,
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    healthy,
  };
}

router.get('/health', async (_req, res) => {
  const { healthy, ...body } = await healthPayload();
  res.status(healthy ? 200 : 503).json(body);
});

router.get('/api/health', async (_req, res) => {
  const { healthy, ...body } = await healthPayload();
  res.status(healthy ? 200 : 503).json(body);
});

export default router;
