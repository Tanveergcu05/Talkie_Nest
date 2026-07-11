import Constants from 'expo-constants';
import hostFile from './serverHost.json';
import { IS_STORE_BUILD } from './constants/links';

type HostConfig = { host?: string; port?: number; useHttps?: boolean };
const hostConfig = hostFile as HostConfig;
const PORT = hostConfig.port || 3000;
const BAKED_LAN_HOST = hostConfig.host || '';
const BAKED_USE_HTTPS = hostConfig.useHttps ?? false;
const ENV_API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') || '';

function buildBaseUrl(host: string, port: number, useHttps = false): string {
  const https = useHttps || port === 443;
  const scheme = https ? 'https' : 'http';
  if ((https && port === 443) || (!https && port === 80)) {
    return `${scheme}://${host}`;
  }
  return `${scheme}://${host}:${port}`;
}

function getExpoHost(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } }).manifest2?.extra
      ?.expoClient?.hostUri ??
    (Constants as { manifest?: { debuggerHost?: string } }).manifest?.debuggerHost;

  if (!hostUri || typeof hostUri !== 'string') return null;
  const host = hostUri.split(':')[0];
  if (!host || host === 'localhost' || host === '127.0.0.1') return null;
  return host;
}

function candidateBases(): string[] {
  if (ENV_API_URL) return [ENV_API_URL];

  // Production/preview builds must use EXPO_PUBLIC_API_URL (set in eas.json)
  if (IS_STORE_BUILD) {
    return ENV_API_URL ? [ENV_API_URL] : [];
  }

  const bases: string[] = [];
  if (BAKED_LAN_HOST) bases.push(buildBaseUrl(BAKED_LAN_HOST, PORT, BAKED_USE_HTTPS));
  bases.push(buildBaseUrl('localhost', PORT, false));
  bases.push(buildBaseUrl('127.0.0.1', PORT, false));
  const expoHost = getExpoHost();
  if (expoHost && !bases.some((b) => b.includes(expoHost))) {
    bases.push(buildBaseUrl(expoHost, PORT, false));
  }
  return bases;
}

export function resetApiBaseUrl(): void {
  resolvedBaseUrl = null;
}

let resolvedBaseUrl: string | null = null;

function defaultBaseUrl(): string {
  const bases = candidateBases();
  if (bases[0]) return bases[0];
  if (IS_STORE_BUILD && ENV_API_URL) return ENV_API_URL;
  return buildBaseUrl('localhost', PORT, false);
}

export function getApiBaseUrl(): string {
  return resolvedBaseUrl ?? defaultBaseUrl();
}

export function getWsUrl(): string {
  return getApiBaseUrl();
}

export function getChatApiUrl(): string {
  return `${getApiBaseUrl()}/api/chat/respond`;
}

export async function resolveApiBaseUrl(): Promise<string> {
  if (resolvedBaseUrl) return resolvedBaseUrl;

  const bases = candidateBases();
  if (IS_STORE_BUILD && bases.length === 0) {
    throw new Error(
      'Production API URL not configured. Set EXPO_PUBLIC_API_URL in eas.json or EAS secrets.',
    );
  }

  for (const base of bases) {
    try {
      const ctrl = new AbortController();
      const isLocal = base.includes('localhost') || base.includes('127.0.0.1');
      const timer = setTimeout(
        () => ctrl.abort(),
        BAKED_USE_HTTPS || base.startsWith('https') ? 4000 : isLocal ? 2000 : 3000,
      );
      const res = await fetch(`${base}/api/match/online-count`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        resolvedBaseUrl = base;
        return base;
      }
    } catch {
      // try next host
    }
  }

  // Do not cache a dead host — caller can retry after server comes up.
  throw new Error(
    `Cannot reach TalkieNest server. Start it on your PC (npm run dev) and use the same Wi‑Fi, or USB with npm run phone.`,
  );
}

export const API_BASE_URL = defaultBaseUrl();
export const WS_URL = API_BASE_URL;
export const CHAT_API_URL = `${API_BASE_URL}/api/chat/respond`;
