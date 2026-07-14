import fs from 'fs';
import path from 'path';
import { google } from 'googleapis';
import { env } from '../config/env.js';

export interface PlayPurchaseVerification {
  orderId: string | null;
  productId: string;
  purchaseState: number;
  consumptionState: number | null;
}

let authClient: InstanceType<typeof google.auth.GoogleAuth> | null | undefined;

function loadServiceAccountCredentials(): Record<string, unknown> | null {
  if (env.googlePlayServiceAccountJson.trim()) {
    try {
      return JSON.parse(env.googlePlayServiceAccountJson) as Record<string, unknown>;
    } catch {
      throw new Error('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON is not valid JSON');
    }
  }

  const keyPath = env.googlePlayServiceAccountPath.trim();
  if (!keyPath) return null;

  const resolved = path.isAbsolute(keyPath) ? keyPath : path.resolve(process.cwd(), keyPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Google Play service account file not found: ${resolved}`);
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8')) as Record<string, unknown>;
}

function getAuthClient(): InstanceType<typeof google.auth.GoogleAuth> | null {
  if (authClient !== undefined) return authClient;

  const credentials = loadServiceAccountCredentials();
  if (!credentials) {
    authClient = null;
    return authClient;
  }

  authClient = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/androidpublisher'],
  });
  return authClient;
}

export function isPlayBillingConfigured(): boolean {
  return Boolean(getAuthClient() && env.googlePlayPackageName.trim());
}

export function isDevSimulatedToken(purchaseToken: string): boolean {
  return purchaseToken.startsWith('dev_sim_');
}

/**
 * Verify a Google Play consumable purchase via Android Publisher API.
 * Throws on invalid or unverified purchases.
 */
export async function verifyGooglePlayPurchase(
  productId: string,
  purchaseToken: string,
): Promise<PlayPurchaseVerification> {
  const packageName = env.googlePlayPackageName.trim();
  if (!packageName) {
    throw new Error('Google Play package name is not configured on the server');
  }

  const auth = getAuthClient();
  if (!auth) {
    throw new Error('Google Play service account is not configured on the server');
  }

  const androidpublisher = google.androidpublisher({ version: 'v3', auth });
  const { data } = await androidpublisher.purchases.products.get({
    packageName,
    productId,
    token: purchaseToken,
  });

  if (!data) {
    throw new Error('Google Play returned no purchase data');
  }

  if (data.purchaseState !== 0) {
    throw new Error('Purchase is not in a completed state');
  }

  if (data.productId && data.productId !== productId) {
    throw new Error('Purchase product does not match the requested product');
  }

  return {
    orderId: data.orderId ?? null,
    productId: data.productId ?? productId,
    purchaseState: data.purchaseState ?? -1,
    consumptionState: data.consumptionState ?? null,
  };
}

/**
 * Mark a consumable Google Play purchase as consumed so the user can buy again.
 * Safe to call when already consumed — Google returns success.
 */
export async function consumeGooglePlayPurchase(
  productId: string,
  purchaseToken: string,
): Promise<void> {
  const packageName = env.googlePlayPackageName.trim();
  if (!packageName) {
    throw new Error('Google Play package name is not configured on the server');
  }

  const auth = getAuthClient();
  if (!auth) {
    throw new Error('Google Play service account is not configured on the server');
  }

  const androidpublisher = google.androidpublisher({ version: 'v3', auth });
  await androidpublisher.purchases.products.consume({
    packageName,
    productId,
    token: purchaseToken,
  });
}

/** Reset cached auth between tests. */
export function resetPlayBillingAuthForTests(): void {
  authClient = undefined;
}
