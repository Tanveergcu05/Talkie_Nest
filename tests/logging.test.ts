import { describe, it, expect, beforeEach } from 'vitest';
import { sanitizeForLog, sanitizeError, REDACTED } from '../server/logging/sanitize.js';
import { isServerReady, markServerReady, resetServerReadyForTests } from '../server/logging/startup.js';
import { isSentryEnabled } from '../server/logging/sentry.js';

const SAMPLE_IMAGE = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA8A/9k=';

describe('log sanitization', () => {
  it('redacts password and token fields by key name', () => {
    const input = {
      username: 'alice',
      password: 'super-secret',
      token: 'jwt-token-value',
      pushToken: 'ExponentPushToken[xxx]',
    };
    const out = sanitizeForLog(input);
    expect(out.username).toBe('alice');
    expect(out.password).toBe(REDACTED);
    expect(out.token).toBe(REDACTED);
    expect(out.pushToken).toBe(REDACTED);
  });

  it('redacts base64 image data URIs in string values', () => {
    const out = sanitizeForLog({
      idCardBase64: SAMPLE_IMAGE,
      note: 'hello',
    });
    expect(out.idCardBase64).toBe(REDACTED);
    expect(out.note).toBe('hello');
  });

  it('redacts nested verification payloads', () => {
    const out = sanitizeForLog({
      body: {
        phone: '+12025551234',
        selfieBase64: SAMPLE_IMAGE,
        authorization: 'Bearer secret',
      },
    });
    expect(out.body.phone).toBe('+12025551234');
    expect(out.body.selfieBase64).toBe(REDACTED);
    expect(out.body.authorization).toBe(REDACTED);
  });

  it('sanitizes Error objects without leaking stack secrets', () => {
    const err = new Error('Login failed for user');
  (err as Error & { cause?: unknown }).cause = { password: 'hidden' };
    const out = sanitizeError(err);
    expect(out.message).toBe('Login failed for user');
    expect(out.name).toBe('Error');
    expect((out.cause as { password: string }).password).toBe(REDACTED);
  });

  it('never includes raw base64 in serialized output', () => {
    const serialized = JSON.stringify(sanitizeForLog({ image: SAMPLE_IMAGE }));
    expect(serialized).not.toContain('/9j/4AAQ');
    expect(serialized).toContain(REDACTED);
  });

  it('redacts short video and audio data URIs, not only images', () => {
    const out = sanitizeForLog({
      clip: 'data:video/mp4;base64,AAAA',
      note: 'data:audio/mpeg;base64,//uQ',
      ok: 'hello',
    });
    expect(out.clip).toBe(REDACTED);
    expect(out.note).toBe(REDACTED);
    expect(out.ok).toBe('hello');
  });

  it('redacts long raw base64 blobs and leaves null/empty values alone', () => {
    expect(sanitizeForLog(null)).toBeNull();
    expect(sanitizeForLog(undefined)).toBeUndefined();
    expect(sanitizeForLog('')).toBe('');
    const blob = 'A'.repeat(200) + '==';
    expect(sanitizeForLog({ payload: blob }).payload).toBe(REDACTED);
  });

  it('redacts secrets inside arrays', () => {
    const out = sanitizeForLog([{ password: 'x' }, { note: 'ok' }]);
    expect(out[0].password).toBe(REDACTED);
    expect(out[1].note).toBe('ok');
  });
});

describe('server readiness state', () => {
  beforeEach(() => {
    resetServerReadyForTests();
  });

  it('starts not ready until marked', () => {
    expect(isServerReady()).toBe(false);
    markServerReady();
    expect(isServerReady()).toBe(true);
  });
});

describe('Sentry integration', () => {
  it('is disabled when SENTRY_DSN is not set', () => {
    expect(isSentryEnabled()).toBe(false);
  });
});

describe('health route helpers', () => {
  it('readiness depends on startup flag', async () => {
    resetServerReadyForTests();
    expect(isServerReady()).toBe(false);
    markServerReady();
    expect(isServerReady()).toBe(true);
  });
});
