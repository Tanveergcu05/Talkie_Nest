import dotenv from 'dotenv';

dotenv.config();

function requireProductionSecret(name: string, value: string, minLength = 32): void {
  if (process.env.NODE_ENV !== 'production') return;
  if (!value || value.length < minLength) {
    throw new Error(`${name} must be set to at least ${minLength} characters in production`);
  }
  const weak = ['change-me', 'dev-jwt-secret', 'talkienest-admin-dev', 'change-me-in-production'];
  if (weak.some((w) => value.toLowerCase().includes(w))) {
    throw new Error(`${name} must not use default/weak values in production`);
  }
}

export const env = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://talkienest:talkienest@localhost:5432/talkienest',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret: process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  aiFallbackEnabled: process.env.AI_FALLBACK_ENABLED !== 'false',
  matchWindowSeconds: parseInt(process.env.MATCH_WINDOW_SECONDS || '90', 10),
  matchQueueTimeoutSeconds: parseInt(process.env.MATCH_QUEUE_TIMEOUT_SECONDS || '5', 10),
  reconnectGraceSeconds: parseInt(process.env.RECONNECT_GRACE_SECONDS || '5', 10),
  adminKey: process.env.ADMIN_KEY || 'talkienest-admin-dev',
  corsOrigin: process.env.CORS_ORIGIN || '',
  trustProxy: process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1',
};

requireProductionSecret('JWT_SECRET', env.jwtSecret, 32);
requireProductionSecret('ADMIN_KEY', env.adminKey, 16);

export function getCorsOrigins(): string[] | true {
  if (env.nodeEnv !== 'production' || !env.corsOrigin.trim()) {
    return true;
  }
  return env.corsOrigin.split(',').map((o) => o.trim()).filter(Boolean);
}
