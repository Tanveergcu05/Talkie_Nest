import { apiFetch } from './apiClient';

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

export async function sendImage(
  roomId: string,
  imageRef?: string,
  viewOnce = false,
): Promise<{
  balance: number;
  message?: { id: string; text: string; type?: string; timestamp: string };
}> {
  const res = await apiFetch<{
    balance: number;
    message?: { id: string; text: string; type?: string; timestamp: string };
  }>('/api/coins/send-image', {
    method: 'POST',
    body: JSON.stringify({ roomId, imageRef, viewOnce }),
  });
  return { balance: res.balance, message: res.message };
}
