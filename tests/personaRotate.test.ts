import { describe, expect, it, beforeEach } from 'vitest';
import {
  pickPersonaForUser,
  rememberPersona,
  recentPersonaIds,
  resetRecentPersonasForTests,
  PERSONAS,
} from '../server/data/personas.js';
import { generateAiPeer } from '../server/utils/ids.js';

describe('AI match persona rotation', () => {
  beforeEach(() => {
    resetRecentPersonasForTests();
  });

  it('picks opposite gender', () => {
    const girl = pickPersonaForUser('Male', ['Music']);
    expect(girl.gender).toBe('Female');
    const boy = pickPersonaForUser('Female', ['Music']);
    expect(boy.gender).toBe('Male');
  });

  it('does not reuse the last persona on the next search for the same user', () => {
    const userId = 'user-rotate-1';
    const seen = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const peer = generateAiPeer(['Music', 'Travel'], 'Male', userId);
      seen.add(peer.name);
      expect(recentPersonaIds(userId)[0]).toBe(peer.personaId);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('exclude list skips remembered ids', () => {
    const girls = PERSONAS.filter((p) => p.gender === 'Female');
    const exclude = girls.slice(0, Math.max(1, girls.length - 1)).map((p) => p.id);
    for (let i = 0; i < 8; i++) {
      const p = pickPersonaForUser('Male', [], exclude);
      expect(exclude).not.toContain(p.id);
    }
  });

  it('rememberPersona keeps a short recency list', () => {
    rememberPersona('u1', 'p-hira');
    rememberPersona('u1', 'p-zara');
    expect(recentPersonaIds('u1')[0]).toBe('p-zara');
    expect(recentPersonaIds('u1')).toContain('p-hira');
  });
});
