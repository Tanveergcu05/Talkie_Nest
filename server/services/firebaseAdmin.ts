import fs from 'fs';
import path from 'path';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';
import { moduleRequire } from '../utils/moduleRefs.js';

const require = moduleRequire(import.meta.url);

type DecodedIdToken = {
  uid: string;
  phone_number?: string;
  /** Seconds since 1970 when the SMS code was entered. */
  auth_time?: number;
  firebase?: { sign_in_provider?: string };
};

type AuthApi = {
  verifyIdToken: (token: string, checkRevoked?: boolean) => Promise<DecodedIdToken>;
};

let authApi: AuthApi | null | undefined;
let initTried = false;

function resolveServiceAccount(): object | null {
  const inline = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (inline) {
    try {
      return JSON.parse(inline) as object;
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is invalid JSON');
    }
  }

  const configured = (process.env.FIREBASE_SERVICE_ACCOUNT_PATH || env.firebaseServiceAccountPath || '').trim();
  const candidates = [
    configured,
    path.join(process.cwd(), 'mobile', 'store', 'fcm-service-account.json'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    const resolved = path.isAbsolute(candidate) ? candidate : path.join(process.cwd(), candidate);
    if (!fs.existsSync(resolved)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as Record<string, unknown>;
      if (parsed.type === 'service_account' && parsed.private_key && parsed.client_email) {
        return parsed;
      }
    } catch {
      // try next
    }
  }
  return null;
}

/** Lazy Firebase Admin init. Returns null until service account is connected. */
function ensureFirebaseAuth(): AuthApi | null {
  if (initTried) return authApi ?? null;
  initTried = true;

  try {
    // firebase-admin v12+ modular surface
    const appMod = require('firebase-admin/app') as {
      initializeApp: (opts: { credential: unknown }) => unknown;
      getApps: () => unknown[];
      cert: (sa: object) => unknown;
    };
    const authMod = require('firebase-admin/auth') as {
      getAuth: () => AuthApi;
    };

    if (!appMod.getApps().length) {
      const sa = resolveServiceAccount();
      if (!sa) {
        logger.warn('Firebase Admin not configured — set FIREBASE_SERVICE_ACCOUNT_PATH or JSON');
        authApi = null;
        return null;
      }
      appMod.initializeApp({ credential: appMod.cert(sa) });
      logger.info('Firebase Admin initialized for phone OTP');
    }

    authApi = authMod.getAuth();
    return authApi;
  } catch (err) {
    logger.warn({ err }, 'Firebase Admin init failed');
    authApi = null;
    return null;
  }
}

export function isFirebaseAdminReady(): boolean {
  return !!ensureFirebaseAuth();
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const auth = ensureFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase is not connected on the server yet.');
  }
  const token = String(idToken || '').trim();
  if (!token) throw new Error('Missing Firebase token.');
  return auth.verifyIdToken(token, true);
}
