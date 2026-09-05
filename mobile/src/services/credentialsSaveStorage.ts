/** Persist Talkie ID + display name until the user confirms they saved them. Password stays in memory only. */

type TokenStore = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

const KEY = 'talkienest_pending_credentials_v1';

export type PendingCredentials = {
  talkieId: string;
  displayName: string;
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

export async function savePendingCredentials(data: PendingCredentials): Promise<void> {
  await store.setItemAsync(KEY, JSON.stringify({
    talkieId: data.talkieId,
    displayName: data.displayName,
  }));
}

export async function loadPendingCredentials(): Promise<PendingCredentials | null> {
  try {
    const raw = await store.getItemAsync(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCredentials & { password?: string };
    if (!parsed?.talkieId || !parsed?.displayName) return null;
    return { talkieId: parsed.talkieId, displayName: parsed.displayName };
  } catch {
    return null;
  }
}

export async function clearPendingCredentials(): Promise<void> {
  await store.deleteItemAsync(KEY);
}
