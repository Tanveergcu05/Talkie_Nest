import fs from 'fs';
import path from 'path';
import { X509Certificate } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { isProductionEnv } from '../config/devBypass.js';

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

function x5cToPem(derB64: string): string {
  const clean = derB64.replace(/\s/g, '');
  const lines = clean.match(/.{1,64}/g) ?? [clean];
  return `-----BEGIN CERTIFICATE-----\n${lines.join('\n')}\n-----END CERTIFICATE-----\n`;
}

function decodeB64UrlJson(part: string): unknown {
  const payload = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = payload + '='.repeat((4 - (payload.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
}

/** Verify an App Store JWS (ES256 + x5c). Rejects unsigned base64 payloads. */
export function verifyAppleSignedJws(jws: string): Record<string, unknown> {
  const parts = jws.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid App Store signed payload');
  }

  let header: { alg?: string; x5c?: string[] };
  try {
    header = decodeB64UrlJson(parts[0]) as { alg?: string; x5c?: string[] };
  } catch {
    throw new Error('Invalid App Store signed payload');
  }

  if (header.alg !== 'ES256') {
    throw new Error('Unsupported App Store signature algorithm');
  }
  const x5c0 = header.x5c?.[0];
  if (!x5c0 || typeof x5c0 !== 'string') {
    throw new Error('App Store payload is missing a signing certificate');
  }

  const pem = x5cToPem(x5c0);
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(jws, pem, { algorithms: ['ES256'] });
  } catch {
    throw new Error('App Store transaction signature is invalid');
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Could not decode App Store transaction payload');
  }

  if (isProductionEnv()) {
    const cert = new X509Certificate(pem);
    const hay = `${cert.issuer} ${cert.subject}`.toLowerCase();
    if (!hay.includes('apple')) {
      throw new Error('App Store payload was not signed by Apple');
    }
  }

  return payload as Record<string, unknown>;
}

function looksLikeJws(token: string): boolean {
  const parts = token.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

function extractTransactionId(purchaseToken: string, orderId?: string): string {
  if (looksLikeJws(purchaseToken)) {
    const payload = verifyAppleSignedJws(purchaseToken);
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

  const info = verifyAppleSignedJws(data.signedTransactionInfo);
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
