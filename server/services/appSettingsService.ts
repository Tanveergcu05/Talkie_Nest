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

export class SettingsError extends Error {}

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
  if (!useMemoryStore) {
    await query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, value],
    );
  }
  memoryOverrides.set(key, value);
}

const VERSION_RE = /^\d{1,5}(\.\d{1,5}){0,3}$/;

function isNewer(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 4; i += 1) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  }
  return false;
}

/** A wrong value here can lock every user out of the app. Returns what is wrong, or null. */
export function findSettingsProblem(s: AppRuntimeSettings): string | null {
  if (s.minAppVersion && !VERSION_RE.test(s.minAppVersion)) return 'Minimum version must look like 1.0.1';
  if (s.latestAppVersion && !VERSION_RE.test(s.latestAppVersion)) return 'Latest version must look like 1.0.1';
  if (s.minAppVersion && s.latestAppVersion && isNewer(s.minAppVersion, s.latestAppVersion)) {
    return 'Minimum version must not be newer than the latest version, or nobody can open the app';
  }
  for (const url of [s.androidStoreUrl, s.iosStoreUrl]) {
    if (url && !/^https:\/\/\S+$/.test(url)) return 'Store links must start with https://';
  }
  if (s.forceUpdateMessage.length > 500) return 'The message must be 500 characters or shorter';
  return null;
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
  const changes = allowed.filter((key) => patch[key] !== undefined)
    .map((key) => [key, String(patch[key] ?? '').trim()] as const);
  const problem = findSettingsProblem({ ...await getRuntimeSettings(), ...Object.fromEntries(changes) });
  if (problem) throw new SettingsError(problem);
  for (const [key, value] of changes) await setOverride(key, value);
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
