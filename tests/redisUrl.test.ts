import { describe, it, expect } from 'vitest';
import { resolveRedisUrl, redisUrlNeedsPasswordInjection } from '../server/config/redisUrl.js';

describe('resolveRedisUrl', () => {
  it('returns URL unchanged when no password env is set', () => {
    expect(resolveRedisUrl('redis://redis:6379')).toBe('redis://redis:6379');
  });

  it('injects password when REDIS_URL has no auth (docker-compose trap)', () => {
    expect(resolveRedisUrl('redis://redis:6379', 'secret123')).toBe('redis://:secret123@redis:6379');
  });

  it('does not double-inject when URL already has password', () => {
    expect(resolveRedisUrl('redis://:already@redis:6379', 'secret123')).toBe('redis://:already@redis:6379');
  });

  it('handles localhost dev URLs', () => {
    expect(resolveRedisUrl('redis://127.0.0.1:6379', 'pw')).toBe('redis://:pw@127.0.0.1:6379');
  });

  it('redisUrlNeedsPasswordInjection detects mismatch', () => {
    expect(redisUrlNeedsPasswordInjection('redis://redis:6379', 'secret')).toBe(true);
    expect(redisUrlNeedsPasswordInjection('redis://:secret@redis:6379', 'secret')).toBe(false);
    expect(redisUrlNeedsPasswordInjection('redis://redis:6379', '')).toBe(false);
  });
});
