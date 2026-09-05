import { describe, it, expect } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';

function user(name: string, gender = 'Male') {
  return memoryStore.register({
    fullName: name,
    age: 25,
    gender,
    interests: ['Music'],
    passwordHash: hashPassword('pass1234'),
  });
}

describe('match queue pairing', () => {
  it('pairs two waiting users and leaves a pending result for the first', () => {
    const a = user('Queue A');
    const b = user('Queue B');
    expect(memoryStore.joinQueue(a.id, 'sock-a')).toBeNull();
    const match = memoryStore.joinQueue(b.id, 'sock-b');
    expect(match).not.toBeNull();
    expect(match!.mode).toBe('p2p');
    expect(match!.peer.id).toBe(a.id);
    const pending = memoryStore.getMatchResult(a.id);
    expect(pending?.peer.id).toBe(b.id);
  });

  it('does not pair a user with themselves on repeated joins', () => {
    const a = user('Solo Repeat');
    expect(memoryStore.joinQueue(a.id, 's1')).toBeNull();
    expect(memoryStore.joinQueue(a.id, 's2')).toBeNull();
  });

  it('skips blocked pairs and flagged accounts', () => {
    const a = user('Blocked A');
    const b = user('Blocked B');
    memoryStore.blockUser(a.id, b.id);
    memoryStore.joinQueue(a.id, 'sa');
    expect(memoryStore.joinQueue(b.id, 'sb')).toBeNull();

    const flagged = user('Flagged');
    const other = user('Free Peer');
    memoryStore.setFlagged(flagged.id, true);
    memoryStore.leaveQueue(a.id);
    memoryStore.leaveQueue(b.id);
    memoryStore.joinQueue(flagged.id, 'sf');
    expect(memoryStore.joinQueue(other.id, 'so')).toBeNull();
  });

  it('pairs concurrent joiners without matching a user to themselves', async () => {
    const a = user('Race A');
    const b = user('Race B');
    const results = await Promise.all([
      Promise.resolve(memoryStore.joinQueue(a.id, 'ra')),
      Promise.resolve(memoryStore.joinQueue(b.id, 'rb')),
    ]);
    const matches = results.filter(Boolean);
    expect(matches.length).toBeGreaterThanOrEqual(1);
    for (const match of matches) {
      expect(match!.mode).toBe('p2p');
      expect([a.id, b.id]).toContain(match!.peer.id);
    }
  });
});
