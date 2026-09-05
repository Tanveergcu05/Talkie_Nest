import { describe, it, expect } from 'vitest';
import {
  parseSocketRedisAdapterMode,
  shouldEnableSocketRedisAdapter,
} from '../server/config/socketAdapter.js';

describe('parseSocketRedisAdapterMode', () => {
  it('defaults to auto', () => {
    expect(parseSocketRedisAdapterMode()).toBe('auto');
    expect(parseSocketRedisAdapterMode('')).toBe('auto');
  });

  it('accepts on/true variants', () => {
    expect(parseSocketRedisAdapterMode('on')).toBe('on');
    expect(parseSocketRedisAdapterMode('true')).toBe('on');
    expect(parseSocketRedisAdapterMode('YES')).toBe('on');
  });

  it('accepts off/false variants', () => {
    expect(parseSocketRedisAdapterMode('off')).toBe('off');
    expect(parseSocketRedisAdapterMode('false')).toBe('off');
    expect(parseSocketRedisAdapterMode('0')).toBe('off');
  });
});

describe('shouldEnableSocketRedisAdapter', () => {
  it('never enables in memory mode', () => {
    expect(shouldEnableSocketRedisAdapter({ mode: 'auto', useMemoryStore: true })).toBe(false);
    expect(shouldEnableSocketRedisAdapter({ mode: 'on', useMemoryStore: true })).toBe(false);
  });

  it('enables in postgres+redis mode for auto and on', () => {
    expect(shouldEnableSocketRedisAdapter({ mode: 'auto', useMemoryStore: false })).toBe(true);
    expect(shouldEnableSocketRedisAdapter({ mode: 'on', useMemoryStore: false })).toBe(true);
  });

  it('respects explicit off even with postgres+redis', () => {
    expect(shouldEnableSocketRedisAdapter({ mode: 'off', useMemoryStore: false })).toBe(false);
  });
});
