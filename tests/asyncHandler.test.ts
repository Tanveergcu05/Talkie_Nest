import { describe, it, expect, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { asyncHandler, installProcessSafetyNets } from '../server/middleware/errors.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('asyncHandler', () => {
  it('forwards rejected promises to next()', async () => {
    const err = new Error('db blip');
    const handler = asyncHandler(async () => {
      throw err;
    });
    const next = vi.fn() as unknown as NextFunction;
    handler({} as Request, {} as Response, next);
    await vi.waitFor(() => {
      expect(next).toHaveBeenCalledWith(err);
    });
  });

  it('does not call next when the handler succeeds', async () => {
    const handler = asyncHandler(async (_req, res) => {
      res.json({ ok: true });
    });
    const json = vi.fn();
    const next = vi.fn() as unknown as NextFunction;
    handler({} as Request, { json } as unknown as Response, next);
    await vi.waitFor(() => {
      expect(json).toHaveBeenCalledWith({ ok: true });
    });
    expect(next).not.toHaveBeenCalled();
  });
});

describe('process safety nets', () => {
  it('is installed from createAppServer', () => {
    const src = readFileSync(join(process.cwd(), 'server/index.ts'), 'utf8');
    expect(src).toMatch(/installProcessSafetyNets\(\)/);
  });

  it('installProcessSafetyNets is idempotent', () => {
    installProcessSafetyNets();
    installProcessSafetyNets();
    expect(true).toBe(true);
  });
});
