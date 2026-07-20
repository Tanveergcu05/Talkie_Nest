import { apiFetch } from './apiClient';
import { MatchedFriend } from '../types';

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

export async function getUserOnlineStatus(userId: string): Promise<boolean> {
  const res = await apiFetch<{ online: boolean }>(`/api/match/user-status/${userId}`);
  return res.online;
}

export interface ReconnectResult {
  roomId: string;
  chatId: string;
  mode: 'p2p';
  peer: MatchResult['peer'];
  peerOnline: boolean;
}

export type ReconnectOutcome =
  | { ok: true; result: ReconnectResult }
  | { ok: false; blocked: true }
  | { ok: false; blocked?: false };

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
    const message = e instanceof Error ? e.message : '';
    if (/blocked/i.test(message)) {
      return { ok: false, blocked: true };
    }
    return { ok: false };
  }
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
  const names = ['TN-48291X', 'TN-71903K', 'TN-33480M', 'TN-88214F'];
  const name = names[Math.floor(Math.random() * names.length)];
  const peerInterests = interests.length ? interests.slice(0, 3) : ['Music', 'Travel', 'Coffee'];
  return {
    roomId: '',
    chatId: `local-${Date.now()}`,
    mode: 'ai_test',
    peer: {
      id: `peer-${Date.now()}`,
      name,
      age: 22 + Math.floor(Math.random() * 8),
      gender: 'Non-binary',
      interests: peerInterests,
      displayId: `${name}X`,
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
