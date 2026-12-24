import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch } from './apiClient';
import { rememberPublicTestServer } from '../config';
import { APP_VERSION } from '../constants/links';
import { isVersionBelow } from '../utils/versionCompare';

const CACHE_KEY = 'talkienest_force_update_config_v1';

export type AppVersionConfig = {
  minVersion: string;
  latestVersion: string;
  forceUpdateEnabled: boolean;
  androidStoreUrl: string;
  iosStoreUrl: string;
  message: string;
  /** Test servers only. */
  testPublicUrl?: string;
};

export type ForceUpdateInfo = {
  required: boolean;
  message: string;
  storeUrl: string;
  minVersion: string;
  currentVersion: string;
};

function toForceUpdateInfo(config: AppVersionConfig): ForceUpdateInfo | null {
  if (!config.forceUpdateEnabled || !config.minVersion) return null;
  if (!isVersionBelow(APP_VERSION, config.minVersion)) return null;

  const storeUrl = Platform.OS === 'ios'
    ? (config.iosStoreUrl || config.androidStoreUrl)
    : (config.androidStoreUrl || config.iosStoreUrl);

  return {
    required: true,
    message: config.message || 'Please update TalkieNest to continue.',
    storeUrl,
    minVersion: config.minVersion,
    currentVersion: APP_VERSION,
  };
}

async function cacheConfig(config: AppVersionConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(config));
  } catch {
    // ignore cache write failures
  }
}

async function readCachedConfig(): Promise<AppVersionConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AppVersionConfig;
  } catch {
    return null;
  }
}

export async function fetchAppVersionConfig(): Promise<AppVersionConfig | null> {
  try {
    const config = await apiFetch<AppVersionConfig>('/api/app/version');
    if (config) await cacheConfig(config);
    await rememberPublicTestServer(config?.testPublicUrl);
    return config;
  } catch {
    return null;
  }
}

/**
 * Blocks the app when the installed version is below server min version.
 * Uses last cached config if the network request fails (can't bypass by going offline).
 */
export async function checkForceUpdate(): Promise<ForceUpdateInfo | null> {
  const live = await fetchAppVersionConfig();
  if (live) return toForceUpdateInfo(live);
  return checkCachedForceUpdate();
}

/** The same check without internet. */
export async function checkCachedForceUpdate(): Promise<ForceUpdateInfo | null> {
  const cached = await readCachedConfig();
  if (cached) return toForceUpdateInfo(cached);

  return null;
}
