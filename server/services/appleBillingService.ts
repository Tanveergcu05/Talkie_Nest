import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface ApplePurchaseVerification {
  transactionId: string;
  originalTransactionId: string | null;
  productId: string;
  bundleId: string;
  environment: 'Sandbox' | 'Production' | string;
}

const PRODUCTION_API = 'https://api.storekit.itunes.apple.com';
const SANDBOX_API = 'https://api.storekit-sandbox.itunes.apple.com';

let cachedAppleJwt: { token: string; expiresAt: number } | null = null;

function loadApplePrivateKey(): string | null {
  const inline = env.applePrivateKey.trim();
  if (inline) {
    return inline.replace(/\\n/g, '\n');
  }

  const keyPath = env.applePrivateKeyPath.trim();
  if (!keyPath) return null;

  const resolved = path.isAbsolute(keyPath) ? keyPath : path.resolve(process.cwd(), keyPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Apple private key file not found: ${resolved}`);
  }
  return fs.readFileSync(resolved, 'utf8');
}

export function isAppleBillingConfigured(): boolean {
  return Boolean(
    env.appleBundleId.trim()
    && env.appleKeyId.trim()
    && env.appleIssuerId.trim()
    && (env.applePrivateKey.trim() || env.applePrivateKeyPath.trim()),
  );
}

/** Reset cached JWT between tests. */
export function resetAppleBillingAuthForTests(): void {
  cachedAppleJwt = null;
}

function getAppleApiJwt(): string {
  if (!isAppleBillingConfigured()) {
    throw new Error('App Store Server API is not configured on the server');
  }

  const now = Math.floor(Date.now() / 1000);
  if (cachedAppleJwt && cachedAppleJwt.expiresAt > now + 60) {
    return cachedAppleJwt.token;
  }

  const privateKey = loadApplePrivateKey();
  if (!privateKey) {
    throw new Error('Apple private key is not configured on the server');
  }

  const expiresIn = 1200; // 20 minutes
  const token = jwt.sign(
    {
      bid: env.appleBundleId.trim(),
    },
    privateKey,
    {
      algorithm: 'ES256',
      keyid: env.appleKeyId.trim(),
      issuer: env.appleIssuerId.trim(),
      audience: 'appstoreconnect-v1',
      expiresIn,
    },
  );

  cachedAppleJwt = { token, expiresAt: now + expiresIn };
  return token;
}

function decodeJwsPayload(jws: string): Record<string, unknown> {
  const parts = jws.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid App Store signed payload');
  }
  const payload = parts[1]
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const padded = payload + '='.repeat((4 - (payload.length % 4)) % 4);
  try {
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new Error('Could not decode App Store transaction payload');
  }
}

function looksLikeJws(token: string): boolean {
  const parts = token.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

function extractTransactionId(purchaseToken: string, orderId?: string): string {
  if (looksLikeJws(purchaseToken)) {
    const payload = decodeJwsPayload(purchaseToken);
    const tid = String(payload.transactionId ?? payload.originalTransactionId ?? '').trim();
    if (tid) return tid;
  }

  const fromOrder = orderId?.trim();
  if (fromOrder) return fromOrder;

  // Raw transaction id from StoreKit
  if (/^\d+$/.test(purchaseToken.trim())) {
    return purchaseToken.trim();
  }

  throw new Error('Could not determine App Store transaction id from purchase token');
}

async function fetchTransactionInfo(
  baseUrl: string,
  transactionId: string,
  bearer: string,
): Promise<Response> {
  return fetch(`${baseUrl}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${bearer}`,
      Accept: 'application/json',
    },
  });
}

/**
 * Verify an App Store consumable purchase via App Store Server API.
 * `purchaseToken` may be a StoreKit 2 JWS, or a numeric transaction id.
 */
export async function verifyAppStorePurchase(
  productId: string,
  purchaseToken: string,
  orderId?: string,
): Promise<ApplePurchaseVerification> {
  if (!isAppleBillingConfigured()) {
    throw new Error('App Store purchase verification is not configured on the server');
  }

  const bundleId = env.appleBundleId.trim();
  const transactionId = extractTransactionId(purchaseToken, orderId);
  const bearer = getAppleApiJwt();

  let response = await fetchTransactionInfo(PRODUCTION_API, transactionId, bearer);
  let environment: ApplePurchaseVerification['environment'] = 'Production';

  // Sandbox purchases (TestFlight / Xcode) live on the sandbox host
  if (response.status === 404 || response.status === 401) {
    const sandbox = await fetchTransactionInfo(SANDBOX_API, transactionId, bearer);
    if (sandbox.ok) {
      response = sandbox;
      environment = 'Sandbox';
    }
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      `App Store verification failed (${response.status})${body ? `: ${body.slice(0, 200)}` : ''}`,
    );
  }

  const data = await response.json() as { signedTransactionInfo?: string };
  if (!data.signedTransactionInfo) {
    throw new Error('App Store returned no signed transaction info');
  }

  const info = decodeJwsPayload(data.signedTransactionInfo);
  const verifiedProductId = String(info.productId ?? '').trim();
  const verifiedBundleId = String(info.bundleId ?? '').trim();
  const verifiedTxId = String(info.transactionId ?? transactionId).trim();
  const originalTransactionId = info.originalTransactionId
    ? String(info.originalTransactionId)
    : null;

  if (verifiedBundleId && verifiedBundleId !== bundleId) {
    throw new Error('Purchase bundle id does not match this app');
  }

  if (verifiedProductId && verifiedProductId !== productId) {
    throw new Error('Purchase product does not match the requested product');
  }

  // revocations / refunds
  if (info.revocationDate) {
    throw new Error('Purchase has been revoked or refunded');
  }

  return {
    transactionId: verifiedTxId,
    originalTransactionId,
    productId: verifiedProductId || productId,
    bundleId: verifiedBundleId || bundleId,
    environment: String(info.environment ?? environment),
  };
}
