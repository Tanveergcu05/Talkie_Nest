import { apiFetch } from './apiClient';
import { PublicUserProfile } from '../types';

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | null;

export async function submitVerification(data: {
  phone: string;
  idCardBase64: string;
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
