import { describe, it, expect } from 'vitest';
import {
  genderToSuffix,
  formatSequentialUserId,
  validateTalkieId,
  normalizeUserId,
  userIdKey,
  generateRoomId,
  isValidCustomUserId,
  oppositeGender,
  generateAiPeer,
} from '../server/utils/ids.js';

describe('Talkie ID utilities', () => {
  it('genderToSuffix returns M for male', () => {
    expect(genderToSuffix('Male')).toBe('M');
    expect(genderToSuffix('male')).toBe('M');
  });

  it('genderToSuffix returns F for female', () => {
    expect(genderToSuffix('Female')).toBe('F');
  });

  it('genderToSuffix returns N for other genders', () => {
    expect(genderToSuffix('Non-binary')).toBe('N');
    expect(genderToSuffix()).toBe('N');
  });

  it('formatSequentialUserId pads sequence number', () => {
    expect(formatSequentialUserId(42, 'Male')).toBe('TN-00042-M');
  });

  it('formatSequentialUserId uses gender suffix', () => {
    expect(formatSequentialUserId(100, 'Female')).toBe('TN-00100-F');
  });

  it('validateTalkieId rejects empty id', () => {
    expect(validateTalkieId('')).toBe('Please enter your Talkie ID');
    expect(validateTalkieId('   ')).toBe('Please enter your Talkie ID');
  });

  it('validateTalkieId rejects too short id', () => {
    expect(validateTalkieId('ab')).toBe('Talkie ID must be at least 3 characters');
  });

  it('validateTalkieId rejects invalid characters', () => {
    expect(validateTalkieId('user@name')).toBe(
      'Use only English letters, numbers, hyphen (-), or underscore (_)',
    );
  });

  it('validateTalkieId accepts valid custom id', () => {
    expect(validateTalkieId('cool_user-1')).toBeNull();
    expect(isValidCustomUserId('cool_user-1')).toBe(true);
  });

  it('normalizeUserId trims whitespace', () => {
    expect(normalizeUserId('  myId  ')).toBe('myId');
  });

  it('userIdKey uppercases for case-insensitive uniqueness', () => {
    expect(userIdKey('TalkieUser')).toBe('TALKIEUSER');
  });

  it('generateRoomId starts with room- prefix', () => {
    expect(generateRoomId()).toMatch(/^room-\d+-[a-z0-9]+$/);
  });

  it('oppositeGender pairs male↔female', () => {
    expect(oppositeGender('Male')).toBe('Female');
    expect(oppositeGender('male')).toBe('Female');
    expect(oppositeGender('Female')).toBe('Male');
    expect(oppositeGender('female')).toBe('Male');
  });

  it('generateAiPeer uses opposite gender and a human first name', () => {
    const forBoy = generateAiPeer(['Music'], 'Male');
    expect(forBoy.gender).toBe('Female');
    expect(forBoy.name).toMatch(/^[A-Za-z]+$/);
    expect(forBoy.name).not.toMatch(/^TN-/);
    expect(forBoy.displayId).toBe(forBoy.name);
    const forGirl = generateAiPeer(['Music'], 'Female');
    expect(forGirl.gender).toBe('Male');
    expect(forGirl.name).toMatch(/^[A-Za-z]+$/);
    expect(forGirl.name).not.toMatch(/^TN-/);
    expect(forBoy.id).not.toMatch(/^ai-peer-/);
  });
});
