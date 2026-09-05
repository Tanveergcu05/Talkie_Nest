import { describe, it, expect } from 'vitest';
import { env, getCorsOrigins } from '../server/config/env.js';

describe('getCorsOrigins (non-production)', () => {
  it('returns the configured origin list when CORS_ORIGIN is set', () => {
    if (!env.corsOrigin.trim()) return;
    const origins = getCorsOrigins();
    expect(origins).toEqual(
      env.corsOrigin.split(',').map((o) => o.trim()).filter(Boolean),
    );
  });

  it('allows missing origin and local dev hosts when CORS_ORIGIN is unset', () => {
    if (env.corsOrigin.trim()) return;
    const origins = getCorsOrigins();
    expect(typeof origins).toBe('function');
    const allow = origins as (
      origin: string | undefined,
      cb: (err: Error | null, allow?: boolean) => void,
    ) => void;

    allow(undefined, (err, ok) => {
      expect(err).toBeNull();
      expect(ok).toBe(true);
    });
    allow('http://localhost:8081', (err, ok) => {
      expect(err).toBeNull();
      expect(ok).toBe(true);
    });
    allow('http://127.0.0.1:5173', (err, ok) => {
      expect(err).toBeNull();
      expect(ok).toBe(true);
    });
    allow('http://192.168.1.20:8081', (err, ok) => {
      expect(err).toBeNull();
      expect(ok).toBe(true);
    });
  });

  it('rejects unexpected remote origins in local mode', () => {
    if (env.corsOrigin.trim()) return;
    const origins = getCorsOrigins();
    expect(typeof origins).toBe('function');
    const allow = origins as (
      origin: string | undefined,
      cb: (err: Error | null, allow?: boolean) => void,
    ) => void;

    allow('https://evil.example', (err, ok) => {
      expect(err).toBeInstanceOf(Error);
      expect(ok).toBeUndefined();
    });
    allow('not a url', (err) => {
      expect(err).toBeInstanceOf(Error);
    });
  });
});
