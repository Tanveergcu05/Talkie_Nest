import { apiFetch } from './apiClient';
import { PublicUserProfile } from '../types';
import { IS_STORE_BUILD } from '../constants/links';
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

/** After send: firebase native SMS, or local test-number bypass. */
let lastOtpMode: 'firebase' | 'test-bypass' | 'server' = 'server';
let lastOtpPhone = '';

export async function sendVerificationOtp(phone: string): Promise<{
  ok: boolean;
  phone: string;
  expiresInSec: number;
  provider?: OtpProvider;
  firebaseReady?: boolean;
  devCode?: string;
}> {
  const server = await apiFetch<{
    ok: boolean;
    phone: string;
    expiresInSec: number;
    provider?: OtpProvider;
    firebaseReady?: boolean;
    devCode?: string;
  }>('/api/auth/verify/phone/send', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });

  const resolvedPhone = e164Phone(server.phone || phone);
  lastOtpPhone = resolvedPhone;

  // Production Firebase path: SMS is sent by Firebase on device
  if (server.provider === 'firebase') {
    const testCode = getFirebaseTestCode(resolvedPhone);

    // Test numbers: skip flaky native SMS (local / non-store). Production rejects this API.
    if (testCode && !IS_STORE_BUILD) {
      clearFirebasePhoneConfirmation();
      lastOtpMode = 'test-bypass';
      return {
        ...server,
        phone: resolvedPhone,
        provider: 'firebase',
        devCode: testCode,
      };
    }

    if (!isFirebasePhoneAuthAvailable()) {
      throw new Error(
        'Phone Auth is not linked in this app build. Restart the API on this computer, then Send OTP again.',
      );
    }
    try {
      const fb = await sendFirebasePhoneOtp(resolvedPhone);
      lastOtpMode = 'firebase';
      lastOtpPhone = fb.phone;
      return { ...server, phone: fb.phone };
    } catch (err) {
      lastOtpMode = 'server';
      throw new Error(formatFirebaseAuthError(err));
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

  try {
    return await apiFetch('/api/auth/verify/phone/confirm', {
      method: 'POST',
      body: JSON.stringify({ code: trimmed }),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (lastOtpPhone && /Firebase phone verification/i.test(msg)) {
      return apiFetch('/api/auth/verify/phone/test-confirm', {
        method: 'POST',
        body: JSON.stringify({ phone: lastOtpPhone, code: trimmed }),
      });
    }
    throw err;
  }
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
