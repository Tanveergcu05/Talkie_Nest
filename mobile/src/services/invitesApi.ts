import { apiFetch } from './apiClient';

export type InviteStatus = 'joined' | 'rewarded' | 'not_counted';

export interface InviteInfo {
  code: string;
  rewards: { inviter: number; friend: number; milestones: { friends: number; coins: number }[] };
  invited: number;
  rewarded: number;
  coinsEarned: number;
  friends: { id: string; name: string; status: InviteStatus; coins: number; joinedAt: string }[];
  /** This account is new enough to enter a friend's code. */
  canUseCode: boolean;
  /** This person joined with a code: what became of it. */
  usedCode: InviteStatus | null;
}

export const getInviteInfo = (): Promise<InviteInfo> => apiFetch<InviteInfo>('/api/invites');

export const sendInviteCode = (code: string): Promise<InviteInfo> => (
  apiFetch<InviteInfo>('/api/invites/use-code', { method: 'POST', body: JSON.stringify({ code }) })
);
