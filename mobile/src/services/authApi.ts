import { ApiError, apiFetch, getToken, setToken, clearToken } from './apiClient';

import { UserProfile } from '../types';



export interface AuthResponse {

  token: string;

  user: {

    id: string;

    userId: string;

    displayName: string;

    gender: string;

    age: number;

    interests: string[];

    coinsBalance: number;

    hasPurchasedCoins?: boolean;

    welcomeBonusClaimed?: boolean;

    welcomeBonusUnlocked?: boolean;

    isVerified?: boolean;

    verificationStatus?: 'pending' | 'approved' | 'rejected' | null;

    avatarUri?: string;

    displayNameChangedAt?: string | null;

    displayNameChangeDaysLeft?: number;

  };

}



export function toProfile(u: AuthResponse['user']): UserProfile {

  return {

    id: u.id,

    userId: u.userId,

    fullName: u.displayName,

    age: u.age,

    gender: u.gender,

    interests: u.interests,

    coinsBalance: u.coinsBalance,

    hasPurchasedCoins: u.hasPurchasedCoins,

    welcomeBonusClaimed: u.welcomeBonusClaimed,

    welcomeBonusUnlocked: u.welcomeBonusUnlocked,

    isVerified: u.isVerified,

    verificationStatus: u.verificationStatus ?? null,

    avatarUri: u.avatarUri,

    displayNameChangedAt: u.displayNameChangedAt ?? null,

    displayNameChangeDaysLeft: u.displayNameChangeDaysLeft ?? 0,

  };

}



export async function registerUser(data: {

  fullName: string;

  age: number;

  gender: string;

  interests: string[];

  password: string;

  customUserId?: string;

  inviteCode?: string;

}): Promise<UserProfile> {

  const res = await apiFetch<AuthResponse>('/api/auth/register', {

    method: 'POST',

    body: JSON.stringify(data),

  });

  await setToken(res.token);

  return toProfile(res.user);

}



/** identifier: Talkie ID or verified phone number. */
export async function loginUser(identifier: string, password: string): Promise<UserProfile> {

  const res = await apiFetch<AuthResponse>('/api/auth/login', {

    method: 'POST',

    body: JSON.stringify({ identifier, password }),

  });

  await setToken(res.token);

  return toProfile(res.user);

}



/** Null: this login is no longer valid. Throws if the server could not be reached. */
export async function fetchMe(): Promise<UserProfile | null> {
  if (!await getToken()) return null;
  try {
    const res = await apiFetch<{ user: AuthResponse['user'] }>('/api/auth/me');
    return toProfile(res.user);
  } catch (err) {
    if (err instanceof ApiError && [401, 403, 404].includes(err.status)) return null;
    throw err;
  }
}



export async function updateProfile(data: {

  displayName: string;

  interests: string[];

  age?: number;

  gender?: string;

  avatarUri?: string;

  userId?: string;

}): Promise<UserProfile> {

  const res = await apiFetch<{ user: AuthResponse['user']; token?: string }>('/api/auth/me', {

    method: 'PATCH',

    body: JSON.stringify(data),

  });

  if (res.token) await setToken(res.token);

  return toProfile(res.user);

}



export async function deleteAccount(password: string, confirmation: string): Promise<void> {
  await apiFetch<{ ok: boolean; message: string }>('/api/auth/me', {
    method: 'DELETE',
    body: JSON.stringify({ password, confirmation }),
  });
  await clearToken();
}
