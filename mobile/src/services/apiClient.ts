import { getApiBaseUrl, resolveApiBaseUrl, resetApiBaseUrl } from '../config';
import { toUserMessage, USER_ERROR } from '../utils/userFacingError';

const TOKEN_KEY = 'talkienest_token';

type TokenStore = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

const memory = new Map<string, string>();

const memoryStore: TokenStore = {
  getItemAsync: async (key) => memory.get(key) ?? null,
  setItemAsync: async (key, value) => {
    memory.set(key, value);
  },
  deleteItemAsync: async (key) => {
    memory.delete(key);
  },
};

function createStore(): TokenStore {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SecureStore = require('expo-secure-store') as TokenStore;
    if (typeof SecureStore.getItemAsync === 'function') {
      return SecureStore;
    }
  } catch {
    // Native module not linked
  }
  return memoryStore;
}

const store = createStore();

let cachedToken: string | null = null;

export async function getToken(): Promise<string | null> {
  if (cachedToken) return cachedToken;
  cachedToken = await store.getItemAsync(TOKEN_KEY);
  return cachedToken;
}

export async function setToken(token: string): Promise<void> {
  cachedToken = token;
  await store.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  cachedToken = null;
  await store.deleteItemAsync(TOKEN_KEY);
}

async function doFetch(path: string, options: RequestInit, headers: Record<string, string>) {
  return fetch(`${getApiBaseUrl()}${path}`, { ...options, headers });
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  await resolveApiBaseUrl();
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await doFetch(path, options, headers);
  } catch {
    resetApiBaseUrl();
    await resolveApiBaseUrl();
    try {
      res = await doFetch(path, options, headers);
    } catch {
      throw new Error(USER_ERROR.connection);
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: '' }));
    const raw = typeof err?.error === 'string' ? err.error : '';
    const fallback =
      res.status === 401
        ? 'Please sign in again.'
        : res.status === 402
          ? 'Not enough coins.'
          : res.status === 403
            ? "You can't do that right now."
            : res.status === 404
              ? 'Not found.'
              : USER_ERROR.generic;
    throw new Error(toUserMessage(raw || fallback, fallback));
  }
  return res.json() as Promise<T>;
}
