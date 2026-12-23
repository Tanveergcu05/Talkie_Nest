import { File } from 'expo-file-system';
import { apiFetch, ApiError, getToken } from './apiClient';
import { resolveApiBaseUrl } from '../config';
import { toUserMessage, USER_ERROR } from '../utils/userFacingError';

export interface CoinTransaction {
  id: string;
  amount: number;
  type: 'welcome' | 'purchase' | 'spend' | 'bonus';
  description: string;
  createdAt: string;
}

export interface CoinWalletInfo {
  balance: number;
  hasPurchased: boolean;
  welcomeBonusClaimed: boolean;
  welcomeBonusUnlocked: boolean;
}

export async function getCoinWallet(): Promise<CoinWalletInfo> {
  const res = await apiFetch<CoinWalletInfo>('/api/coins/balance');
  return {
    balance: res.balance ?? 0,
    hasPurchased: res.hasPurchased ?? false,
    welcomeBonusClaimed: res.welcomeBonusClaimed ?? false,
    welcomeBonusUnlocked: res.welcomeBonusUnlocked ?? false,
  };
}

export async function getCoinBalance(): Promise<number> {
  const wallet = await getCoinWallet();
  return wallet.balance;
}

export async function getCoinHistory(): Promise<CoinTransaction[]> {
  const res = await apiFetch<{ history: CoinTransaction[] }>('/api/coins/history');
  return res.history ?? [];
}

export async function loadCoins(amount = 500): Promise<CoinWalletInfo> {
  const res = await apiFetch<{ balance: number; hasPurchased?: boolean }>('/api/coins/load', {
    method: 'POST',
    body: JSON.stringify({ amount }),
  });
  const wallet = await getCoinWallet();
  return { ...wallet, balance: res.balance, hasPurchased: true };
}

export interface VerifyPurchasePayload {
  productId: string;
  purchaseToken: string;
  platform: 'android' | 'ios';
  orderId?: string;
}

export interface VerifyPurchaseResult extends CoinWalletInfo {
  coinsGranted?: number;
  duplicate?: boolean;
}

export async function verifyPurchase(payload: VerifyPurchasePayload): Promise<VerifyPurchaseResult> {
  const res = await apiFetch<VerifyPurchaseResult>('/api/coins/verify-purchase', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    balance: res.balance ?? 0,
    hasPurchased: res.hasPurchased ?? true,
    welcomeBonusClaimed: res.welcomeBonusClaimed ?? false,
    welcomeBonusUnlocked: res.welcomeBonusUnlocked ?? false,
    coinsGranted: res.coinsGranted,
    duplicate: res.duplicate,
  };
}

export async function unlockWelcomeBonus(): Promise<CoinWalletInfo> {
  await apiFetch('/api/coins/unlock-welcome', { method: 'POST', body: '{}' });
  return getCoinWallet();
}

export async function claimWelcomeBonus(): Promise<CoinWalletInfo> {
  await apiFetch('/api/coins/claim-welcome', { method: 'POST', body: '{}' });
  return getCoinWallet();
}

export interface DailyRewardStatus {
  claimedToday: boolean;
  streak: number;
  nextReward: number;
}

export async function getDailyRewardStatus(): Promise<DailyRewardStatus> {
  return apiFetch<DailyRewardStatus>('/api/coins/daily-reward');
}

export async function claimDailyReward(): Promise<{
  balance: number;
  streak: number;
  reward: number;
}> {
  return apiFetch<{ balance: number; streak: number; reward: number }>('/api/coins/daily-reward', {
    method: 'POST',
    body: '{}',
  });
}

export interface AdRewardStatus {
  available: boolean;
  error?: string;
  remainingToday?: number;
  /** 'google': coins arrive by themselves after Google tells the server. 'app': test servers. */
  confirmedBy: 'google' | 'app';
  reward: number;
}

export async function getAdRewardStatus(): Promise<AdRewardStatus> {
  return apiFetch<AdRewardStatus>('/api/coins/ad-reward');
}

export async function claimAdReward(): Promise<{
  balance: number;
  reward: number;
  remainingToday?: number;
}> {
  return apiFetch<{ balance: number; reward: number; remainingToday?: number }>('/api/coins/ad-reward', {
    method: 'POST',
    body: '{}',
  });
}

/** Sends the file from disk as it is: a video held in memory as text can crash phones with little RAM. */
async function uploadMedia(fileUri: string, kind: 'image' | 'video' | 'audio'): Promise<string> {
  const base = await resolveApiBaseUrl();
  const token = await getToken();
  let res: Awaited<ReturnType<File['upload']>>;
  try {
    res = await new File(fileUri).upload(`${base}/api/media/${kind}`, {
      httpMethod: 'POST',
      mimeType: 'application/octet-stream',
      headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${token ?? ''}` },
    });
  } catch {
    throw new Error(USER_ERROR.connection);
  }
  let body: { mediaRef?: string; error?: string } = {};
  try {
    body = JSON.parse(res.body);
  } catch {
    // A proxy in between can answer with a web page.
  }
  if (res.status !== 200 || !body.mediaRef) {
    throw new ApiError(toUserMessage(body.error || USER_ERROR.generic, USER_ERROR.generic), res.status, body);
  }
  return body.mediaRef;
}

export async function sendMedia(
  roomId: string,
  fileUri: string,
  mediaType: 'image' | 'video' | 'audio' = 'image',
  viewOnce = false,
): Promise<{
  balance: number;
  message?: {
    id: string;
    text: string;
    type?: string;
    mediaType?: string;
    timestamp: string;
  };
}> {
  const mediaRef = await uploadMedia(fileUri, mediaType);
  const res = await apiFetch<{
    balance: number;
    message?: {
      id: string;
      text: string;
      type?: string;
      mediaType?: string;
      timestamp: string;
    };
  }>('/api/coins/send-media', {
    method: 'POST',
    body: JSON.stringify({ roomId, mediaRef, mediaType, viewOnce }),
  });
  return { balance: res.balance, message: res.message };
}

export async function verifyPurchaseOnServer(body: {
  productId: string;
  purchaseToken: string;
  platform: 'ios' | 'android';
  orderId?: string;
}): Promise<CoinWalletInfo> {
  const res = await apiFetch<{
    balance: number;
    hasPurchased?: boolean;
    coinsGranted?: number;
    duplicate?: boolean;
  }>('/api/coins/verify-purchase', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const wallet = await getCoinWallet();
  return { ...wallet, balance: res.balance, hasPurchased: true };
}
