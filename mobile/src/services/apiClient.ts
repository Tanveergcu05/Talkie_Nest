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

const REQUEST_TIMEOUT_MS = 25_000;

function withTimeout(userSignal?: AbortSignal): { signal: AbortSignal; dispose: () => void } {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  const onUserAbort = () => ctrl.abort();
  if (userSignal) {
    if (userSignal.aborted) ctrl.abort();
    else userSignal.addEventListener('abort', onUserAbort, { once: true });
  }
  return {
    signal: ctrl.signal,
    dispose: () => {
      clearTimeout(timer);
      userSignal?.removeEventListener('abort', onUserAbort);
    },
  };
}

function parseBody(text: string): unknown {
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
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

  const timed = withTimeout(options.signal ?? undefined);
  const fetchOpts: RequestInit = { ...options, signal: timed.signal };

  let res: Response;
  try {
    try {
      res = await doFetch(path, fetchOpts, headers);
    } catch {
      resetApiBaseUrl();
      await resolveApiBaseUrl();
      res = await doFetch(path, fetchOpts, headers);
    }
  } catch {
    throw new Error(USER_ERROR.connection);
  } finally {
    timed.dispose();
  }

  const text = await res.text();
  const parsed = parseBody(text);

  if (!res.ok) {
    const raw = parsed && typeof parsed === 'object' && typeof (parsed as { error?: unknown }).error === 'string'
      ? (parsed as { error: string }).error
      : '';
    const fallback =
      res.status === 401
        ? 'Please sign in again.'
        : res.status === 402
          ? 'Not enough coins.'
          : res.status === 403
            ? "You can't do that right now."
            : res.status === 404
              ? 'Not found.'
              : res.status === 409
                ? 'That is already in use. Try another.'
                : res.status === 429
                  ? 'Too many requests, please try again later.'
                  : res.status >= 500
                    ? USER_ERROR.generic
                    : USER_ERROR.generic;
    throw new Error(toUserMessage(raw || fallback, fallback));
  }
  if (parsed === null) {
    throw new Error(USER_ERROR.generic);
  }
  return parsed as T;
}
