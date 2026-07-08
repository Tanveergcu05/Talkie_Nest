import Constants from 'expo-constants';
import hostFile from './serverHost.json';

const PORT = (hostFile as { port?: number }).port || 3000;
const BAKED_LAN_HOST = (hostFile as { host?: string }).host || '';

/**
 * Hosts to try, in order:
 * 1. localhost / 127.0.0.1 — works with USB + adb reverse
 * 2. PC LAN IP baked at build time — works on same Wi‑Fi without cable
 * 3. Expo manifest host (dev client)
 */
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

function candidateHosts(): string[] {
  // LAN first = works without USB on same Wi‑Fi; localhost = USB adb reverse
  const hosts: string[] = [];
  if (BAKED_LAN_HOST) hosts.push(BAKED_LAN_HOST);
  const expoHost = getExpoHost();
  if (expoHost && !hosts.includes(expoHost)) hosts.push(expoHost);
  hosts.push('localhost', '127.0.0.1');
  return hosts;
}

/** Clear cached host (e.g. after cable unplug / network change). */
export function resetApiBaseUrl(): void {
  resolvedBaseUrl = null;
}


let resolvedBaseUrl: string | null = null;

/** Prefer LAN when no probe yet so Wi‑Fi works without cable after install. */
function defaultBaseUrl(): string {
  if (BAKED_LAN_HOST) return `http://${BAKED_LAN_HOST}:${PORT}`;
  return `http://localhost:${PORT}`;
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

/** Probe USB (localhost) then Wi‑Fi (LAN IP). Call once at app start. */
export async function resolveApiBaseUrl(): Promise<string> {
  if (resolvedBaseUrl) return resolvedBaseUrl;

  for (const host of candidateHosts()) {
    const base = `http://${host}:${PORT}`;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1200);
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

  // Server not reachable — keep LAN default for when PC comes online on Wi‑Fi
  resolvedBaseUrl = defaultBaseUrl();
  return resolvedBaseUrl;
}

// Legacy exports (read current resolved / default URL)
export const API_BASE_URL = defaultBaseUrl();
export const WS_URL = API_BASE_URL;
export const CHAT_API_URL = `${API_BASE_URL}/api/chat/respond`;
