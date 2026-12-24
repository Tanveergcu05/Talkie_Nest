/** Test builds find the server again when the USB cable is gone and the PC has a new Wi-Fi address. */
import { createServer } from 'http';
import type { AddressInfo } from 'net';
import { Server } from 'socket.io';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, string>());
const variant = vi.hoisted(() => ({ store: false }));
vi.mock('../mobile/node_modules/@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => store.get(k) ?? null,
    setItem: async (k: string, v: string) => { store.set(k, v); },
  },
}));
vi.mock('../mobile/node_modules/expo-constants', () => ({
  default: { expoConfig: { extra: { apiUrl: 'http://192.168.100.19:3000' } } },
}));
vi.mock('../mobile/src/constants/links', () => ({ get IS_STORE_BUILD() { return variant.store; } }));
vi.mock('../mobile/src/services/apiClient', () => ({ getToken: async () => 'token' }));

let online: Set<string>;
let asked: string[];

beforeEach(() => {
  vi.resetModules();
  store.clear();
  variant.store = false;
  online = new Set();
  asked = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const base = new URL(url).origin;
    asked.push(base);
    if (!online.has(base)) throw new Error('Network request failed');
    return { ok: true, json: async () => ({ count: 1 }) };
  });
});
afterEach(() => vi.unstubAllGlobals());

const config = () => import('../mobile/src/config');

describe('server lookup', () => {
  it('finds a new address on the Wi-Fi after the cable is removed, and remembers it', async () => {
    const { resolveApiBaseUrl, resetApiBaseUrl } = await config();
    online.add('http://127.0.0.1:3000');
    expect(await resolveApiBaseUrl()).toBe('http://127.0.0.1:3000');

    online = new Set(['http://192.168.100.151:3000']);
    resetApiBaseUrl();
    expect(await resolveApiBaseUrl()).toBe('http://192.168.100.151:3000');

    vi.resetModules();
    asked = [];
    expect(await (await config()).resolveApiBaseUrl()).toBe('http://192.168.100.151:3000');
    expect(asked.length).toBeLessThan(10);
  });

  it('works on mobile data once the server has named its public address, and takes a typed address', async () => {
    const home = await config();
    await home.rememberPublicTestServer('https://some-test.trycloudflare.com');
    online.add('https://some-test.trycloudflare.com');
    expect(await home.resolveApiBaseUrl()).toBe('https://some-test.trycloudflare.com');

    online.add('https://other.trycloudflare.com');
    expect(await home.switchTestServer(' other.trycloudflare.com/ ')).toBe(true);
    expect(home.getApiBaseUrl()).toBe('https://other.trycloudflare.com');
    expect(await home.switchTestServer('https://nobody.example.org')).toBe(false);
    expect(home.getApiBaseUrl()).toBe('https://other.trycloudflare.com');
  });

  it('tries again after an answer that was cut off while it was read', async () => {
    const { resolveApiBaseUrl } = await config();
    vi.useFakeTimers();
    try {
      vi.stubGlobal('fetch', async () => ({ ok: true, json: () => new Promise(() => {}) }));
      const first = resolveApiBaseUrl().catch((err: Error) => err.message);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(await first).toContain("Can't connect");
      vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ count: 1 }) }));
      expect(await resolveApiBaseUrl()).toMatch(/^http/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never searches the network in a store build', async () => {
    variant.store = true;
    online.add('http://192.168.100.151:3000');
    await expect((await config()).resolveApiBaseUrl()).rejects.toThrow("Can't connect");
    expect(asked).toEqual(['http://192.168.100.19:3000']);
  });

  it('moves an open connection to the new address by itself', async () => {
    const start = async () => {
      const http = createServer();
      const io = new Server(http);
      await new Promise<void>((done) => { http.listen(0, '127.0.0.1', done); });
      return { io, url: `http://127.0.0.1:${(http.address() as AddressInfo).port}` };
    };
    const [cable, wifi] = [await start(), await start()];
    let current = cable.url;
    let cached: string | null = null;
    vi.doMock('../mobile/src/config', () => ({
      getWsUrl: () => cached ?? current,
      hasOtherServerAddress: () => true,
      resetApiBaseUrl: () => { cached = null; },
      resolveApiBaseUrl: async () => { cached ??= current; return cached; },
    }));
    const { connectSocket, disconnectSocket, onSocket, isSocketConnected } = await import('../mobile/src/services/socketService');
    const heard = vi.fn();
    onSocket('hello', heard);
    await connectSocket();
    current = wifi.url;
    await cable.io.close();
    await vi.waitFor(() => expect(wifi.io.sockets.sockets.size).toBe(1), { timeout: 15_000 });
    await vi.waitFor(() => expect(isSocketConnected()).toBe(true));
    wifi.io.emit('hello');
    await vi.waitFor(() => expect(heard).toHaveBeenCalledTimes(1));
    disconnectSocket();
    await wifi.io.close();
    vi.doUnmock('../mobile/src/config');
  }, 30_000);
});
