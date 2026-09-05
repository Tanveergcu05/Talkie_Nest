/**
 * Mirrors mobile auth/match/coins API mapping without importing Expo.
 * Used to prove client-shaped requests stay in sync with server responses.
 */
import { jsonFetch } from './journeyServer.js';

export interface ClientProfile {
  id: string;
  userId: string;
  fullName: string;
  age: number;
  gender: string;
  interests: string[];
  coinsBalance: number;
  hasPurchasedCoins: boolean;
}

export interface ClientWallet {
  balance: number;
  hasPurchased: boolean;
  welcomeBonusClaimed: boolean;
  welcomeBonusUnlocked: boolean;
}

export function createMobileClient(baseUrl: string) {
  let token: string | null = null;

  async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await jsonFetch<T & { error?: string }>(baseUrl, method, path, {
      token: token ?? undefined,
      body,
    });
    if (res.status < 200 || res.status >= 300) {
      const raw = typeof res.body?.error === 'string' ? res.body.error : 'request failed';
      const err = new Error(raw) as Error & { status: number; body: unknown };
      err.status = res.status;
      err.body = res.body;
      throw err;
    }
    return res.body;
  }

  return {
    getToken: () => token,
    async register(data: {
      fullName: string;
      age: number;
      gender: string;
      interests: string[];
      password: string;
      customUserId?: string;
    }): Promise<ClientProfile> {
      const res = await api<{ token: string; user: Record<string, unknown> }>(
        'POST',
        '/api/auth/register',
        data,
      );
      token = res.token;
      return toProfile(res.user);
    },
    async login(displayName: string, password: string): Promise<ClientProfile> {
      const res = await api<{ token: string; user: Record<string, unknown> }>(
        'POST',
        '/api/auth/login',
        { displayName, password },
      );
      token = res.token;
      return toProfile(res.user);
    },
    async fetchMe(): Promise<ClientProfile | null> {
      try {
        const res = await api<{ user: Record<string, unknown> }>('GET', '/api/auth/me');
        return toProfile(res.user);
      } catch {
        return null;
      }
    },
    async updateProfile(data: { displayName: string; interests: string[]; age?: number }): Promise<ClientProfile> {
      const res = await api<{ user: Record<string, unknown>; token?: string }>(
        'PATCH',
        '/api/auth/me',
        data,
      );
      if (res.token) token = res.token;
      return toProfile(res.user);
    },
    async getOnlineCount(): Promise<number> {
      const res = await api<{ count: number; freeCount?: number }>('GET', '/api/match/online-count');
      return res.count;
    },
    async getWallet(): Promise<ClientWallet> {
      const res = await api<ClientWallet>('GET', '/api/coins/balance');
      return {
        balance: res.balance ?? 0,
        hasPurchased: res.hasPurchased ?? false,
        welcomeBonusClaimed: res.welcomeBonusClaimed ?? false,
        welcomeBonusUnlocked: res.welcomeBonusUnlocked ?? false,
      };
    },
    async getHistory(): Promise<unknown[]> {
      const res = await api<{ history?: unknown[]; transactions?: unknown[] }>(
        'GET',
        '/api/coins/history',
      );
      return res.history ?? res.transactions ?? [];
    },
    async unlockWelcome() {
      await api('POST', '/api/coins/unlock-welcome', {});
      return this.getWallet();
    },
    async claimWelcome() {
      await api('POST', '/api/coins/claim-welcome', {});
      return this.getWallet();
    },
    async joinQueue(socketId?: string) {
      return api<Record<string, unknown>>('POST', '/api/match/join', socketId ? { socketId } : {});
    },
    async cancelQueue() {
      return api('POST', '/api/match/cancel', {});
    },
    async requestAiFallback() {
      return api('POST', '/api/match/ai-fallback', {});
    },
    clearToken() {
      token = null;
    },
  };
}

function toProfile(u: Record<string, unknown>): ClientProfile {
  return {
    id: String(u.id),
    userId: String(u.userId),
    fullName: String(u.displayName),
    age: Number(u.age),
    gender: String(u.gender),
    interests: Array.isArray(u.interests) ? (u.interests as string[]) : [],
    coinsBalance: Number(u.coinsBalance ?? 0),
    hasPurchasedCoins: Boolean(u.hasPurchasedCoins),
  };
}
