import dotenv from 'dotenv';
import { resolveRedisUrl } from './redisUrl.js';
import { parseSocketRedisAdapterMode } from './socketAdapter.js';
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

/** Printed in older versions of this public repository, so it opens nothing. */
const PUBLIC_ADMIN_KEY = 'talkienest-admin-dev';

/** Empty when no own key is set: the admin panel then refuses everyone. */
function ownAdminKey(): string {
  const key = process.env.ADMIN_KEY || '';
  return key === PUBLIC_ADMIN_KEY ? '' : key;
}

export const env = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://talkienest:talkienest@localhost:5432/talkienest',
  redisUrl: resolveRedisUrl(
    process.env.REDIS_URL || 'redis://localhost:6379',
    process.env.REDIS_PASSWORD,
  ),
  /** Socket.IO cross-instance pub/sub: auto (default) | on | off */
  socketRedisAdapter: parseSocketRedisAdapterMode(process.env.SOCKET_REDIS_ADAPTER),
  jwtSecret: process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  /** Folder for photos, videos and voice notes. Back it up together with the database. */
  mediaDir: process.env.MEDIA_DIR || 'data/media',
  /** Encrypts ID pictures and report evidence. Derived from JWT_SECRET when empty. */
  documentEncryptionKey: process.env.DOCUMENT_ENCRYPTION_KEY || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  /** gemini-2.0-flash, used before, was shut down by Google in June 2026. */
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  /** AI chat partner, always labelled as AI. Off: the app does not offer it at the moment. */
  aiFallbackEnabled: process.env.AI_FALLBACK_ENABLED === 'true',
  matchWindowSeconds: parseInt(process.env.MATCH_WINDOW_SECONDS || '90', 10),
  reconnectGraceSeconds: parseInt(process.env.RECONNECT_GRACE_SECONDS || '5', 10),
  adminKey: ownAdminKey(),
  corsOrigin: process.env.CORS_ORIGIN || '',
  /** Test servers show SMS codes in the app. Never on a test server that is open to the internet. */
  showTestCodes: process.env.NODE_ENV !== 'production' && process.env.HIDE_TEST_CODES !== '1',
  /** Test servers only: where phones outside the home network reach this server. */
  testPublicUrl: process.env.NODE_ENV !== 'production' ? (process.env.TEST_PUBLIC_URL || '') : '',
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
  /** AdMob rewarded unit whose confirmed views earn coins (the number after the slash). */
  admobRewardedAdUnit: process.env.ADMOB_REWARDED_AD_UNIT || '9991032477',
  /** Checks profile and chat photos with Gemini before they are shown. Needs GEMINI_API_KEY. */
  photoModerationEnabled: process.env.PHOTO_MODERATION_ENABLED === 'true',
  /** Support contact shown in legal pages and Play Store listing. */
  supportEmail: process.env.SUPPORT_EMAIL || 'talkienest@gmail.com',
  /**
   * Minimum mobile app version allowed (semver, e.g. 1.0.1).
   * Clients below this see a blocking force-update screen. Empty = no force.
   */
  minAppVersion: (process.env.MIN_APP_VERSION || '').trim(),
  /** Latest published app version (informational; optional). */
  latestAppVersion: (process.env.LATEST_APP_VERSION || process.env.MIN_APP_VERSION || '').trim(),
  androidStoreUrl: (process.env.ANDROID_STORE_URL || 'https://play.google.com/store/apps/details?id=com.talkienest.app').trim(),
  iosStoreUrl: (process.env.IOS_STORE_URL || '').trim(),
  forceUpdateMessage: (process.env.FORCE_UPDATE_MESSAGE || 'A new version of TalkieNest is required. Please update to continue.').trim(),
  /**
   * Phone OTP provider: firebase | twilio | dev
   * firebase = client Firebase Phone Auth + server ID token verify
   * twilio = server-sent SMS (legacy)
   * dev = log code to server console
   */
  otpProvider: (process.env.OTP_PROVIDER || 'firebase').trim().toLowerCase() as 'firebase' | 'twilio' | 'dev',
  /** Firebase Admin SDK service account JSON path (phone OTP token verify). */
  firebaseServiceAccountPath: (process.env.FIREBASE_SERVICE_ACCOUNT_PATH || 'mobile/store/fcm-service-account.json').trim(),
  /** Pino log level: trace | debug | info | warn | error | fatal */
  logLevel: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
  /** Sentry DSN — leave empty to disable error reporting */
  sentryDsn: process.env.SENTRY_DSN || '',
  sentryRelease: process.env.SENTRY_RELEASE || '',
  sentryTracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || '0.1'),
};

requireProductionSecret('JWT_SECRET', env.jwtSecret, 32);
requireProductionSecret('ADMIN_KEY', env.adminKey, 16);
// Its own key: replacing JWT_SECRET must never make the stored chats unreadable.
requireProductionSecret('DOCUMENT_ENCRYPTION_KEY', env.documentEncryptionKey, 32);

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
