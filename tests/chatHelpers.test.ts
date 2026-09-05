import { describe, it, expect } from 'vitest';
import { peerIdFromChat, isChatParticipant } from '../server/services/chatService.js';

describe('chat participant helpers', () => {
  const p2p: { user_a_id: string; user_b_id: string | null } = { user_a_id: 'alice', user_b_id: 'bob' };
  const ai: { user_a_id: string; user_b_id: string | null } = { user_a_id: 'alice', user_b_id: null };

  it('identifies both peers in a p2p chat', () => {
    expect(isChatParticipant(p2p, 'alice')).toBe(true);
    expect(isChatParticipant(p2p, 'bob')).toBe(true);
    expect(isChatParticipant(p2p, 'stranger')).toBe(false);
    expect(isChatParticipant(p2p, '')).toBe(false);
  });

  it('treats a null peer as an AI chat that still belongs to user A', () => {
    expect(isChatParticipant(ai, 'alice')).toBe(true);
    expect(isChatParticipant(ai, 'bob')).toBe(false);
    expect(peerIdFromChat(ai, 'alice')).toBeNull();
  });

  it('returns the opposite user id for each participant', () => {
    expect(peerIdFromChat(p2p, 'alice')).toBe('bob');
    expect(peerIdFromChat(p2p, 'bob')).toBe('alice');
  });
});
