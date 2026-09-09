import { describe, it, expect } from 'vitest';
import { pickPersonaForUser, PERSONAS } from '../server/data/personas.js';
import { generateAiPeer } from '../server/utils/ids.js';

describe('persona rotation', () => {
  it('picks opposite gender for male/female users', () => {
    expect(pickPersonaForUser('Male').gender).toBe('Female');
    expect(pickPersonaForUser('Female').gender).toBe('Male');
  });

  it('skips recently used persona ids so names change on a new search', () => {
    const first = pickPersonaForUser('Male', ['Travel']);
    const second = pickPersonaForUser('Male', ['Travel'], [first.id]);
    expect(second.id).not.toBe(first.id);
    expect(second.name).not.toBe(first.name);
  });

  it('still returns a persona if every candidate was excluded', () => {
    const girls = PERSONAS.filter((p) => p.gender === 'Female').map((p) => p.id);
    const picked = pickPersonaForUser('Male', [], girls);
    expect(picked.gender).toBe('Female');
  });

  it('generateAiPeer rotates when exclude list is passed', () => {
    const a = generateAiPeer(['Music'], 'Male');
    const b = generateAiPeer(['Music'], 'Male', [a.personaId]);
    expect(b.personaId).not.toBe(a.personaId);
    expect(b.name).not.toBe(a.name);
  });
});
