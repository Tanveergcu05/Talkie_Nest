import { apiFetch } from './apiClient';
import { PublicUserProfile } from '../types';
import {
  clearFirebasePhoneConfirmation,
  confirmFirebasePhoneOtp,
  e164Phone,
  formatFirebaseAuthError,
  getFirebaseTestCode,
  isFirebasePhoneAuthAvailable,
  sendFirebasePhoneOtp,
} from './firebasePhoneAuth';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | null;
export type OtpProvider = 'firebase' | 'twilio' | 'dev';

/** After send: firebase native SMS, local test-number bypass, or server SMS fallback. */
let lastOtpMode: 'firebase' | 'test-bypass' | 'server' = 'server';
let lastOtpPhone = '';

async function sendServerOtp(phone: string, fallback: boolean) {
  return apiFetch<{
    ok: boolean;
    phone: string;
    expiresInSec: number;
    provider?: OtpProvider;
    firebaseReady?: boolean;
    devCode?: string;
  }>('/api/auth/verify/phone/send', {
    method: 'POST',
    body: JSON.stringify({ phone, fallback: fallback || undefined }),
  });
}

export async function sendVerificationOtp(phone: string): Promise<{
  ok: boolean;
  phone: string;
  expiresInSec: number;
  provider?: OtpProvider;
  firebaseReady?: boolean;
  devCode?: string;
}> {
  const server = await sendServerOtp(phone, false);

  const resolvedPhone = e164Phone(server.phone || phone);
  lastOtpPhone = resolvedPhone;

  const testCode = getFirebaseTestCode(resolvedPhone);
  if (testCode) {
    clearFirebasePhoneConfirmation();
    lastOtpMode = 'test-bypass';
    return {
      ...server,
      phone: resolvedPhone,
      provider: 'firebase',
      devCode: testCode,
    };
  }

  // Production Firebase path: SMS is sent by Firebase on device
  if (server.provider === 'firebase') {
    const tryNative = async () => {
      if (!isFirebasePhoneAuthAvailable()) {
        throw new Error('FIREBASE_AUTH_NOT_LINKED');
      }
      const fb = await sendFirebasePhoneOtp(resolvedPhone);
      lastOtpMode = 'firebase';
      lastOtpPhone = fb.phone;
      return { ...server, phone: fb.phone };
    };

    try {
      return await tryNative();
    } catch (err) {
      // Native Phone Auth missing or rejected — fall back to server SMS / console OTP
      try {
        const fallback = await sendServerOtp(resolvedPhone, true);
        lastOtpMode = 'server';
        lastOtpPhone = e164Phone(fallback.phone || resolvedPhone);
        return { ...fallback, phone: lastOtpPhone };
      } catch {
        lastOtpMode = 'server';
        throw new Error(formatFirebaseAuthError(err));
      }
    }
  }

  lastOtpMode = 'server';
  return { ...server, phone: resolvedPhone };
}

export async function confirmVerificationOtp(code: string): Promise<{
  ok: boolean;
  phone: string;
  phoneVerified: boolean;
  provider?: OtpProvider;
}> {
  const trimmed = String(code || '').trim();

  // Local test-number path (no native Firebase SMS session)
  if (lastOtpMode === 'test-bypass' && lastOtpPhone) {
    return apiFetch('/api/auth/verify/phone/test-confirm', {
      method: 'POST',
      body: JSON.stringify({ phone: lastOtpPhone, code: trimmed }),
    });
  }

  // Firebase native confirm → server token verify
  if (lastOtpMode === 'firebase' && isFirebasePhoneAuthAvailable()) {
    try {
      const { idToken, phone } = await confirmFirebasePhoneOtp(trimmed);
      const res = await apiFetch<{
        ok: boolean;
        phone: string;
        phoneVerified: boolean;
        provider?: OtpProvider;
      }>('/api/auth/verify/phone/firebase', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      return { ...res, phone: res.phone || phone };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg !== 'FIREBASE_AUTH_NOT_LINKED') {
        throw new Error(formatFirebaseAuthError(err));
      }
    }
  }

  return apiFetch('/api/auth/verify/phone/confirm', {
    method: 'POST',
    body: JSON.stringify({ code: trimmed }),
  });
}

export async function confirmFirebasePhoneOnServer(idToken: string): Promise<{
  ok: boolean;
  phone: string;
  phoneVerified: boolean;
}> {
  return apiFetch('/api/auth/verify/phone/firebase', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
}

export async function fetchPhoneVerificationStatus(): Promise<{
  verified: boolean;
  phone: string | null;
  provider?: OtpProvider;
  firebaseReady?: boolean;
}> {
  return apiFetch('/api/auth/verify/phone/status');
}

export async function submitVerification(data: {
  phone: string;
  idCardBase64: string;
  idCardBackBase64: string;
  selfieBase64: string;
}): Promise<{ isVerified: boolean; verificationStatus: VerificationStatus }> {
  return apiFetch('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function fetchPublicProfile(userId: string): Promise<PublicUserProfile> {
  const res = await apiFetch<{ profile: PublicUserProfile }>(`/api/auth/profile/${userId}`);
  return res.profile;
}
