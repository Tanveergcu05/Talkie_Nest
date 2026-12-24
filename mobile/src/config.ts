import AsyncStorage from '@react-native-async-storage/async-storage';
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

/** Test builds know more than one address of the server, such as USB cable and Wi-Fi. */
export function hasOtherServerAddress(): boolean {
  return candidateBases().length > 1;
}

export function resetApiBaseUrl(): void {
  resolvedBaseUrl = null;
}

let resolvedBaseUrl: string | null = null;
/** Test builds: where the server was last found on the Wi-Fi. */
const FOUND_SERVER_KEY = 'talkienest_test_server';
/** Test builds: the server's address for phones on other networks. */
const PUBLIC_SERVER_KEY = 'talkienest_test_public_server';

/** Set while the test server is open to the internet, for links that friends elsewhere open. */
let publicTestServer: string | null = null;

/** The server names this address itself, so a phone that was once at home also works on mobile data. */
export async function rememberPublicTestServer(url: string | undefined): Promise<void> {
  publicTestServer = !IS_STORE_BUILD && url && /^https:\/\/[\w.-]+$/.test(url) ? url : null;
  if (!publicTestServer) return;
  await AsyncStorage.setItem(PUBLIC_SERVER_KEY, publicTestServer).catch(() => {});
}

/** Test builds: use the server a tester typed in. Returns false when no TalkieNest server answers there. */
export async function switchTestServer(typed: string): Promise<boolean> {
  if (IS_STORE_BUILD) return false;
  const host = typed.trim().replace(/\/+$/, '');
  const url = /^https?:\/\//i.test(host) ? host : `https://${host}`;
  if (!host || !(await answers(url, 15_000))) return false;
  await AsyncStorage.setItem(FOUND_SERVER_KEY, url).catch(() => {});
  resolvedBaseUrl = url;
  return true;
}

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

  let base = publicTestServer ?? getApiBaseUrl();
  // Friend's phone cannot open 127.0.0.1 on your PC — use LAN host when available
  if (/127\.0\.0\.1|localhost/i.test(base) && BAKED_LAN_HOST) {
    base = buildBaseUrl(BAKED_LAN_HOST, PORT, BAKED_USE_HTTPS);
  }
  return `${base.replace(/\/$/, '')}/download`;
}

/** The page a friend opens from an invite: it shows the code and leads to the app. */
export function getInviteUrl(code: string): string {
  return getAppDownloadUrl().replace(/\/download\/?$/i, `/invite/${code}`);
}

export function getWsUrl(): string {
  return getApiBaseUrl();
}

export function getChatApiUrl(): string {
  return `${getApiBaseUrl()}/api/chat/respond`;
}

async function answers(base: string, timeoutMs: number): Promise<boolean> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Cancelling alone is not enough: an answer cancelled while it is being read never finishes,
  // and the app would wait for its server forever.
  const tooLate = new Promise<false>((resolve) => {
    timer = setTimeout(() => { resolve(false); ctrl.abort(); }, timeoutMs);
  });
  const asked = (async () => {
    const res = await fetch(`${base}/api/match/online-count`, { signal: ctrl.signal });
    return res.ok && typeof (await res.json())?.count === 'number';
  })().catch(() => false);
  return Promise.race([asked, tooLate]).finally(() => clearTimeout(timer));
}

/** Asks all at once, so that addresses which no longer exist cost no time. */
function firstToAnswer(bases: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    Promise.all(bases.map(async (base) => {
      // A phone with little memory can need several seconds for its first request.
      if (await answers(base, 8000)) resolve(base);
    })).then(() => resolve(null));
  });
}

/**
 * Test builds only: the router can give the test PC a new address at any time,
 * so ask every address of the home network that the build knows.
 */
async function findServerOnWifi(): Promise<string | null> {
  const known = /^http:\/\/((?:192\.168|10\.\d+)\.\d+)\.\d+/;
  const network = known.exec(EXTRA_API_URL)?.[1] ?? known.exec(`http://${BAKED_LAN_HOST}`)?.[1];
  if (!network) return null;
  const all = Array.from({ length: 254 }, (_, i) => buildBaseUrl(`${network}.${i + 1}`, PORT));
  // Small groups: asking 64 at once froze phones with little memory.
  const size = 24;
  for (let i = 0; i < all.length; i += size) {
    const group = all.slice(i, i + size);
    const found = await Promise.all(group.map((base) => answers(base, 2000)));
    const base = group[found.indexOf(true)];
    if (base) {
      AsyncStorage.setItem(FOUND_SERVER_KEY, base).catch(() => {});
      return base;
    }
  }
  return null;
}

let resolving: Promise<string> | null = null;

export function resolveApiBaseUrl(): Promise<string> {
  if (resolvedBaseUrl) return Promise.resolve(resolvedBaseUrl);
  resolving ??= resolveServer().finally(() => { resolving = null; });
  return resolving;
}

async function resolveServer(): Promise<string> {

  const bases = candidateBases();
  if (IS_STORE_BUILD && bases.length === 0) {
    throw new Error('TalkieNest is temporarily unavailable. Please try again later.');
  }

  const saved = IS_STORE_BUILD ? [] : await Promise.all(
    [FOUND_SERVER_KEY, PUBLIC_SERVER_KEY].map((key) => AsyncStorage.getItem(key).catch(() => null)),
  );
  const known = await firstToAnswer([...new Set([...saved.filter((url): url is string => !!url), ...bases])]);
  if (known) {
    resolvedBaseUrl = known;
    return known;
  }

  if (!IS_STORE_BUILD) {
    const found = await findServerOnWifi();
    if (found) {
      resolvedBaseUrl = found;
      return found;
    }
  }

  // Do not cache a dead host — caller can retry after server comes up.
  throw new Error("Can't connect right now. Check your internet and try again.");
}

export const API_BASE_URL = defaultBaseUrl();
export const WS_URL = API_BASE_URL;
export const CHAT_API_URL = `${API_BASE_URL}/api/chat/respond`;
