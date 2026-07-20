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
  /** Android app package name — must match Play Console (e.g. com.talkienest.app). */
  googlePlayPackageName: process.env.GOOGLE_PLAY_PACKAGE_NAME || 'com.talkienest.app',
  /** Path to Google Play service account JSON for receipt verification. */
  googlePlayServiceAccountPath: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_PATH || '',
  /** Inline service account JSON (alternative to PATH — useful in container secrets). */
  googlePlayServiceAccountJson: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || '',
  /** iOS App Store — bundle id must match App Store Connect / Expo app.json. */
  appleBundleId: process.env.APPLE_BUNDLE_ID || 'com.talkienest.app',
  /** App Store Connect API Key ID (Subscriptions / In-App Purchase key). */
  appleKeyId: process.env.APPLE_KEY_ID || '',
  /** App Store Connect Issuer ID (UUID). */
  appleIssuerId: process.env.APPLE_ISSUER_ID || '',
  /** .p8 private key contents (use \\n for newlines in env). Overrides PATH when set. */
  applePrivateKey: process.env.APPLE_PRIVATE_KEY || '',
  /** Path to AuthKey_XXXXX.p8 downloaded from App Store Connect. */
  applePrivateKeyPath: process.env.APPLE_PRIVATE_KEY_PATH || '',
  /** Support contact shown in legal pages and Play Store listing. */
  supportEmail: process.env.SUPPORT_EMAIL || 'support@talkienest.com',
  /** Pino log level: trace | debug | info | warn | error | fatal */
  logLevel: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  /** Sentry DSN — leave empty to disable error reporting */
  sentryDsn: process.env.SENTRY_DSN || '',
  sentryRelease: process.env.SENTRY_RELEASE || '',
  sentryTracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || '0.1'),
};

requireProductionSecret('JWT_SECRET', env.jwtSecret, 32);
requireProductionSecret('ADMIN_KEY', env.adminKey, 16);

if (env.nodeEnv === 'production' && !env.corsOrigin.trim()) {
  throw new Error('CORS_ORIGIN must be set to one or more allowed origins in production');
}

export function getCorsOrigins(): string[] | true {
  if (env.nodeEnv !== 'production') return true;
  const origins = env.corsOrigin.split(',').map((o) => o.trim()).filter(Boolean);
  if (origins.length === 0) {
    throw new Error('CORS_ORIGIN must include at least one origin in production');
  }
  return origins;
}
