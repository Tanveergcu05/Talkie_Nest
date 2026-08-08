import { query } from '../db/pool.js';
import { env } from '../config/env.js';
import { useMemoryStore } from '../store/memory.js';
import { getOtpProvider } from './otpService.js';
import { isFirebaseAdminReady } from './firebaseAdmin.js';
import { COIN_PRODUCTS, COIN_PRODUCT_IDS } from '../constants/products.js';

export type AppRuntimeSettings = {
  minAppVersion: string;
  latestAppVersion: string;
  forceUpdateMessage: string;
  androidStoreUrl: string;
  iosStoreUrl: string;
};

const memoryOverrides = new Map<string, string>();

function defaults(): AppRuntimeSettings {
  return {
    minAppVersion: env.minAppVersion || '',
    latestAppVersion: env.latestAppVersion || env.minAppVersion || '',
    forceUpdateMessage: env.forceUpdateMessage,
    androidStoreUrl: env.androidStoreUrl,
    iosStoreUrl: env.iosStoreUrl || env.androidStoreUrl,
  };
}

async function getOverride(key: string): Promise<string | null> {
  if (useMemoryStore) {
    return memoryOverrides.has(key) ? memoryOverrides.get(key)! : null;
  }
  try {
    const result = await query<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = $1',
      [key],
    );
    return result.rows[0]?.value ?? null;
  } catch {
    return memoryOverrides.get(key) ?? null;
  }
}

async function setOverride(key: string, value: string): Promise<void> {
  memoryOverrides.set(key, value);
  if (useMemoryStore) return;
  try {
    await query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, value],
    );
  } catch {
    // table may not exist yet — memory override still applies this process
  }
}

export async function getRuntimeSettings(): Promise<AppRuntimeSettings> {
  const base = defaults();
  const keys: (keyof AppRuntimeSettings)[] = [
    'minAppVersion',
    'latestAppVersion',
    'forceUpdateMessage',
    'androidStoreUrl',
    'iosStoreUrl',
  ];
  const out = { ...base };
  for (const key of keys) {
    const override = await getOverride(key);
    if (override !== null) out[key] = override;
  }
  return out;
}

export async function updateRuntimeSettings(
  patch: Partial<AppRuntimeSettings>,
): Promise<AppRuntimeSettings> {
  const allowed: (keyof AppRuntimeSettings)[] = [
    'minAppVersion',
    'latestAppVersion',
    'forceUpdateMessage',
    'androidStoreUrl',
    'iosStoreUrl',
  ];
  for (const key of allowed) {
    if (patch[key] === undefined) continue;
    const value = String(patch[key] ?? '').trim();
    await setOverride(key, value);
  }
  return getRuntimeSettings();
}

export async function getPublicAppConfig() {
  const s = await getRuntimeSettings();
  const minVersion = s.minAppVersion || '0.0.0';
  return {
    minVersion,
    latestVersion: s.latestAppVersion || minVersion,
    forceUpdateEnabled: !!s.minAppVersion,
    androidStoreUrl: s.androidStoreUrl,
    iosStoreUrl: s.iosStoreUrl || s.androidStoreUrl,
    message: s.forceUpdateMessage,
    otpProvider: getOtpProvider(),
    firebaseReady: isFirebaseAdminReady(),
  };
}

export async function getAdminAppConfig() {
  const publicCfg = await getPublicAppConfig();
  const settings = await getRuntimeSettings();
  return {
    ...publicCfg,
    settings,
    coinProducts: COIN_PRODUCT_IDS.map((id) => ({
      productId: id,
      coins: COIN_PRODUCTS[id].coins,
      fallbackPrice: COIN_PRODUCTS[id].fallbackPrice,
    })),
    envDefaults: defaults(),
  };
}
