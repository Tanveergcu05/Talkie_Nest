import './setup';
import { render, type RenderOptions } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import type { AdminAppConfig, AdminStats, AdminUser } from '../../src/admin/types';
import type { MatchedFriend, UserProfile } from '../../src/types';

export function renderUi(ui: ReactElement, options?: RenderOptions) {
  const user = userEvent.setup();
  return { user, ...render(ui, options) };
}

export const testProfile: UserProfile = {
  fullName: 'Alex Rivers',
  age: 24,
  gender: 'Male',
  interests: ['Travel', 'Coffee'],
};

export const testFriend: MatchedFriend = {
  id: 'peer-1',
  name: 'TN-48291X',
  age: 22,
  gender: 'Female',
  interests: ['Travel', 'Music'],
};

export const sampleStats: AdminStats = {
  totalUsers: 10,
  onlineUsers: 3,
  activeChats: 2,
  flaggedUsers: 1,
  totalReports: 4,
  totalMessages: 99,
  pendingVerifications: 2,
};

export const sampleUsers: AdminUser[] = [
  {
    id: 'u1',
    userId: 'TN-111',
    displayName: 'Alice',
    gender: 'Female',
    age: 25,
    coinsBalance: 100,
    purchasedCoinsTotal: 50,
    isFlagged: false,
    isVerified: true,
    verificationStatus: 'approved',
    online: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    verificationPhone: '+15550001',
  },
  {
    id: 'u2',
    userId: 'TN-222',
    displayName: 'Bob',
    gender: 'Male',
    age: 30,
    coinsBalance: 0,
    purchasedCoinsTotal: 0,
    isFlagged: true,
    isVerified: false,
    verificationStatus: 'pending',
    online: false,
    createdAt: '2026-01-02T00:00:00.000Z',
    verificationPhone: null,
  },
];

export const sampleAppConfig: AdminAppConfig = {
  minVersion: '',
  latestVersion: '1.0.1',
  forceUpdateEnabled: false,
  androidStoreUrl: 'https://play.google.com/store',
  iosStoreUrl: 'https://apps.apple.com',
  message: '',
  otpProvider: 'firebase',
  firebaseReady: true,
  settings: {
    minAppVersion: '',
    latestAppVersion: '1.0.1',
    forceUpdateMessage: 'Please update',
    androidStoreUrl: 'https://play.google.com/store',
    iosStoreUrl: 'https://apps.apple.com',
  },
  coinProducts: [{ productId: 'coins_100', coins: 100, fallbackPrice: 'Rs 150' }],
  envDefaults: {
    minAppVersion: '',
    latestAppVersion: '1.0.1',
    forceUpdateMessage: '',
    androidStoreUrl: '',
    iosStoreUrl: '',
  },
};

export function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

export function stubFetch(handler: (url: string, init?: RequestInit) => unknown | Promise<unknown>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const result = await handler(url, init);
    if (result && typeof result === 'object' && 'status' in result && 'json' in result) {
      return result as Response;
    }
    return jsonResponse(result ?? {}) as unknown as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
