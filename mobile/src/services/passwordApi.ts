import { UserProfile } from '../types';
import { apiFetch, replaceLogin, setToken } from './apiClient';
import { AuthResponse, toProfile } from './authApi';
import {
  confirmFirebasePhoneOtp, formatFirebaseAuthError, isFirebasePhoneAuthAvailable, sendFirebasePhoneOtp,
} from './firebasePhoneAuth';
import { getNotificationsEnabled, registerForPushNotifications } from './notificationService';
import { connectSocket, disconnectSocket } from './socketService';

/** Signs out every other phone. This one gets a new login. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  disconnectSocket();
  try {
    await replaceLogin(() => apiFetch<AuthResponse>('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }));
    // The server forgot every phone's notification token.
    if (await getNotificationsEnabled()) registerForPushNotifications().catch(() => {});
  } finally {
    connectSocket().catch(() => {});
  }
}

export interface ResetAccount { userId: string; displayName: string }

export interface SentCode {
  phone: string;
  /** Firebase sends and checks the SMS on this phone; otherwise our server does. */
  viaFirebase: boolean;
  /** Only test servers fill this. */
  devCode?: string;
}

const post = <T>(path: string, body: unknown) => apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) });

export async function sendResetCode(phone: string): Promise<SentCode> {
  const res = await post<{ provider: string; phone: string; devCode?: string }>(
    '/api/auth/password/reset/start',
    { phone },
  );
  if (res.provider !== 'firebase') return { phone: res.phone, viaFirebase: false, devCode: res.devCode };
  if (!isFirebasePhoneAuthAvailable()) throw new Error('SMS codes are not available in this version of the app.');
  try {
    await sendFirebasePhoneOtp(res.phone);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
  return { phone: res.phone, viaFirebase: true };
}

export async function checkResetCode(
  sent: SentCode,
  code: string,
): Promise<{ resetToken: string; accounts: ResetAccount[] }> {
  let proof: Record<string, string> = { phone: sent.phone, code };
  if (sent.viaFirebase) {
    try {
      proof = { idToken: (await confirmFirebasePhoneOtp(code)).idToken };
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }
  return post('/api/auth/password/reset/verify', proof);
}

export async function finishReset(resetToken: string, talkieId: string, newPassword: string): Promise<UserProfile> {
  const res = await post<AuthResponse>('/api/auth/password/reset/finish', { resetToken, talkieId, newPassword });
  await setToken(res.token);
  return toProfile(res.user);
}
