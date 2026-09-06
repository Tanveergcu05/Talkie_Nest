import Constants from 'expo-constants';
import hostFile from './serverHost.json';
import { IS_STORE_BUILD } from './constants/links';

type HostConfig = { host?: string; port?: number; useHttps?: boolean };
const hostConfig = hostFile as HostConfig;
const PORT = hostConfig.port || 3000;
const BAKED_LAN_HOST = hostConfig.host || '';
const BAKED_USE_HTTPS = hostConfig.useHttps ?? false;

function isUsableApiUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  const cleaned = url.replace(/\/$/, '').trim();
  if (!cleaned) return false;
  // Placeholder from templates / old .env — never use as the only API host
  if (/yourdomain\.com/i.test(cleaned)) return false;
  if (/example\.com/i.test(cleaned)) return false;
  return true;
}

const EXTRA_API_URL = (() => {
  const extra = Constants.expoConfig?.extra as { apiUrl?: string } | undefined;
  const raw = (extra?.apiUrl || process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');
  return isUsableApiUrl(raw) ? raw : '';
})();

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
  // Store/preview builds: only the configured public API URL
  if (IS_STORE_BUILD) {
    return EXTRA_API_URL ? [EXTRA_API_URL] : [];
  }

  // Dev builds: try configured URL first (LAN for Wi‑Fi APK, localhost for USB),
  // then USB reverse + baked LAN host as fallbacks.
  const bases: string[] = [];
  const push = (url: string) => {
    if (url && !bases.includes(url)) bases.push(url);
  };

  if (EXTRA_API_URL) push(EXTRA_API_URL);
  push(buildBaseUrl('127.0.0.1', PORT, false));
  push(buildBaseUrl('localhost', PORT, false));
  if (BAKED_LAN_HOST) push(buildBaseUrl(BAKED_LAN_HOST, PORT, BAKED_USE_HTTPS));
  const expoHost = getExpoHost();
  if (expoHost) push(buildBaseUrl(expoHost, PORT, false));

  return bases;
}

export function resetApiBaseUrl(): void {
  resolvedBaseUrl = null;
  resolveInFlight = null;
}

let resolvedBaseUrl: string | null = null;
let resolveInFlight: Promise<string> | null = null;

function defaultBaseUrl(): string {
  const bases = candidateBases();
  if (bases[0]) return bases[0];
  if (IS_STORE_BUILD && EXTRA_API_URL) return EXTRA_API_URL;
  return buildBaseUrl('127.0.0.1', PORT, false);
}

export function getApiBaseUrl(): string {
  return resolvedBaseUrl ?? defaultBaseUrl();
}

/** Public page friends can open to install TalkieNest (APK / store). */
export function getAppDownloadUrl(): string {
  const override = (process.env.EXPO_PUBLIC_APP_DOWNLOAD_URL || '').replace(/\/$/, '').trim();
  if (isUsableApiUrl(override)) {
    return /\/download\/?$/i.test(override) ? override : `${override}/download`;
  }

  let base = getApiBaseUrl();
  // Friend's phone cannot open 127.0.0.1 on your PC — use LAN host when available
  if (/127\.0\.0\.1|localhost/i.test(base) && BAKED_LAN_HOST) {
    base = buildBaseUrl(BAKED_LAN_HOST, PORT, BAKED_USE_HTTPS);
  }
  return `${base.replace(/\/$/, '')}/download`;
}

export function getWsUrl(): string {
  return getApiBaseUrl();
}

export function getChatApiUrl(): string {
  return `${getApiBaseUrl()}/api/chat/respond`;
}

export async function resolveApiBaseUrl(): Promise<string> {
  if (resolvedBaseUrl) return resolvedBaseUrl;
  if (resolveInFlight) return resolveInFlight;

  resolveInFlight = (async () => {
    const bases = candidateBases();
    if (IS_STORE_BUILD && bases.length === 0) {
      throw new Error('TalkieNest is temporarily unavailable. Please try again later.');
    }

    for (const base of bases) {
      try {
        const ctrl = new AbortController();
        const isLocal = base.includes('localhost') || base.includes('127.0.0.1');
        const timer = setTimeout(
          () => ctrl.abort(),
          BAKED_USE_HTTPS || base.startsWith('https') ? 4000 : isLocal ? 2500 : 3500,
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
    throw new Error("Can't connect right now. Check your internet and try again.");
  })().finally(() => {
    resolveInFlight = null;
  });

  return resolveInFlight;
}

export const API_BASE_URL = defaultBaseUrl();
export const WS_URL = API_BASE_URL;
export const CHAT_API_URL = `${API_BASE_URL}/api/chat/respond`;
