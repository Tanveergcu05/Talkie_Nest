import { describe, it, expect } from 'vitest';
import {
  pickPersonaForUser,
  getPersonaById,
  oppositePersonaGender,
  PERSONAS,
} from '../server/data/personas.js';

describe('personas', () => {
  it('picks an opposite-gender persona for male and female users', () => {
    for (let i = 0; i < 8; i++) {
      expect(pickPersonaForUser('Male').gender).toBe('Female');
      expect(pickPersonaForUser('Female').gender).toBe('Male');
    }
  });

  it('prefers overlapping interests when ranking', () => {
    const picked = pickPersonaForUser('Female', ['Gaming', 'Tech']);
    expect(picked.gender).toBe('Male');
    expect(picked.interests.some((tag) => /gaming|tech/i.test(tag))).toBe(true);
  });

  it('still returns a persona for empty interests and unknown gender', () => {
    const picked = pickPersonaForUser(undefined, []);
    expect(PERSONAS).toContainEqual(picked);
    expect(picked.name).toMatch(/^[A-Za-z]+$/);
  });

  it('getPersonaById returns null for missing or empty ids', () => {
    expect(getPersonaById('')).toBeNull();
    expect(getPersonaById(null)).toBeNull();
    expect(getPersonaById('no-such-persona')).toBeNull();
    expect(getPersonaById(PERSONAS[0].id)?.id).toBe(PERSONAS[0].id);
  });

  it('oppositePersonaGender maps M/F and randomizes otherwise', () => {
    expect(oppositePersonaGender('Male')).toBe('Female');
    expect(oppositePersonaGender('female')).toBe('Male');
    expect(['Male', 'Female']).toContain(oppositePersonaGender('Non-binary'));
  });
});
