import { ApiError, apiFetch } from './apiClient';
import { MatchedFriend } from '../types';
import { createPresenceLoader } from './presenceBatch';

export interface MatchResult {
  roomId: string;
  chatId: string;
  mode: 'p2p' | 'ai_test';
  peer: MatchedFriend & { displayId?: string };
  expiresAt: string;
}

export async function getOnlineCount(): Promise<number> {
  const res = await apiFetch<{ count: number; freeCount?: number }>('/api/match/online-count');
  return res.count;
}

export interface OnlinePreviewUser {
  id: string;
  userId: string;
  displayName: string;
  gender: string;
  label: 'boy' | 'girl' | 'other';
  age: number;
  online: true;
}

export async function getOnlinePreview(limit = 20): Promise<OnlinePreviewUser[]> {
  const res = await apiFetch<{ users: OnlinePreviewUser[] }>(
    `/api/match/online-preview?limit=${Math.min(limit, 20)}`,
  );
  return res.users || [];
}

export interface LookupUserResult {
  id: string;
  userId: string;
  displayName: string;
  age: number;
  gender: string;
  interests: string[];
  isVerified?: boolean;
  avatarUri?: string;
  online: boolean;
}

export async function lookupTalkieId(talkieId: string): Promise<LookupUserResult & { balance: number }> {
  const res = await apiFetch<{ user: LookupUserResult; balance: number }>('/api/match/lookup', {
    method: 'POST',
    body: JSON.stringify({ talkieId: talkieId.trim() }),
  });
  return { ...res.user, balance: res.balance ?? 0 };
}

export const ID_SEARCH_COST = 100;

export async function getUserOnlineStatus(userId: string): Promise<boolean> {
  const res = await apiFetch<{ online: boolean }>(`/api/match/user-status/${userId}`);
  return res.online;
}

/**
 * Online status for many friends in one request (falls back to per-id calls
 * when the server is an older build without the batch endpoint).
 */
export const getUsersOnlineStatus = createPresenceLoader({
  fetchBatch: async (ids) => {
    const res = await apiFetch<{ online: Record<string, boolean> }>('/api/match/presence', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
    return res.online || {};
  },
  fetchOne: getUserOnlineStatus,
});

export interface ReconnectResult {
  roomId: string;
  chatId: string;
  mode: 'p2p';
  peer: MatchResult['peer'];
  peerOnline: boolean;
}

export type ReconnectOutcome =
  | { ok: true; result: ReconnectResult }
  | { ok: false; blocked?: boolean; needsRequest?: boolean };

export async function reconnectToPeer(peerId: string): Promise<ReconnectResult | null> {
  const outcome = await reconnectToPeerDetailed(peerId);
  return outcome.ok ? outcome.result : null;
}

export async function reconnectToPeerDetailed(peerId: string): Promise<ReconnectOutcome> {
  try {
    const result = await apiFetch<ReconnectResult>(`/api/match/reconnect/${peerId}`, {
      method: 'POST',
      body: '{}',
    });
    return { ok: true, result };
  } catch (e: unknown) {
    const data = e instanceof ApiError ? e.data : {};
    return { ok: false, blocked: !!data.blocked, needsRequest: !!data.needsRequest };
  }
}

export interface ChatRequest {
  id: string;
  createdAt: string;
  from: MatchedFriend & { displayId?: string };
}

/** 'open': both already share a chat, or the other person had asked first. */
export async function sendChatRequest(peerId: string): Promise<'sent' | 'open'> {
  const res = await apiFetch<{ status: 'sent' | 'open' }>('/api/match/requests', {
    method: 'POST',
    body: JSON.stringify({ peerId }),
  });
  return res.status;
}

export async function getChatRequests(): Promise<ChatRequest[]> {
  return (await apiFetch<{ requests: ChatRequest[] }>('/api/match/requests')).requests;
}

export async function answerChatRequest(requestId: string, accept: boolean): Promise<void> {
  await apiFetch(`/api/match/requests/${requestId}/respond`, {
    method: 'POST',
    body: JSON.stringify({ accept }),
  });
}


export async function joinMatchQueue(socketId?: string): Promise<MatchResult | { status: string }> {
  return apiFetch<MatchResult | { status: string }>('/api/match/join', {
    method: 'POST',
    body: JSON.stringify(socketId ? { socketId } : {}),
  });
}

export async function cancelMatchQueue(): Promise<void> {
  await apiFetch('/api/match/cancel', { method: 'POST', body: '{}' });
}

export async function requestAiFallback(): Promise<MatchResult> {
  return apiFetch<MatchResult>('/api/match/ai-fallback', { method: 'POST', body: '{}' });
}

/** Always works — solo testing when server/socket unavailable. */
export function createLocalMatch(interests: string[] = ['Travel', 'Coffee', 'Music']): MatchResult {
  const girlNames = ['Louna', 'Aliza', 'Sonia', 'Saba', 'Noreen', 'Hira', 'Zara', 'Ayesha'];
  const boyNames = ['Ahmed', 'Bilal', 'Omar', 'Hamza', 'Zain', 'Hassan', 'Rayyan', 'Ali'];
  const gender = Math.random() < 0.5 ? 'Female' : 'Male';
  const pool = gender === 'Female' ? girlNames : boyNames;
  const name = pool[Math.floor(Math.random() * pool.length)];
  const peerInterests = interests.length ? interests.slice(0, 3) : ['Music', 'Travel', 'Coffee'];
  return {
    roomId: '',
    chatId: `local-${Date.now()}`,
    mode: 'ai_test',
    peer: {
      id: `peer-${Date.now()}`,
      name,
      age: 22 + Math.floor(Math.random() * 8),
      gender,
      interests: peerInterests,
      displayId: name,
    },
    expiresAt: new Date(Date.now() + 90_000).toISOString(),
  };
}

export function isMatchResult(value: MatchResult | { status: string }): value is MatchResult {
  return 'roomId' in value && 'peer' in value;
}

export function matchResultToFriend(result: MatchResult): MatchedFriend {
  const p = result.peer;
  return {
    id: p.id,
    name: p.name,
    age: p.age,
    gender: p.gender,
    interests: p.interests,
    roomId: result.roomId,
    chatId: result.chatId,
    mode: result.mode,
    isVerified: p.isVerified,
    avatarUri: p.avatarUri,
    displayId: p.displayId,
  };
}
