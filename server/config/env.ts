import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://talkienest:talkienest@localhost:5432/talkienest',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret: process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  aiFallbackEnabled: process.env.AI_FALLBACK_ENABLED !== 'false',
  matchWindowSeconds: parseInt(process.env.MATCH_WINDOW_SECONDS || '90', 10),
  matchQueueTimeoutSeconds: parseInt(process.env.MATCH_QUEUE_TIMEOUT_SECONDS || '5', 10),
  reconnectGraceSeconds: parseInt(process.env.RECONNECT_GRACE_SECONDS || '5', 10),
};
