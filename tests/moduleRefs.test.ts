import { describe, it, expect } from 'vitest';
import path from 'path';
import { pathToFileURL } from 'url';
import { moduleDirectory, moduleRequire, isExecutedDirectly } from '../server/utils/moduleRefs.js';

describe('moduleRefs (ESM + bundled CJS safe)', () => {
  it('moduleDirectory resolves from a real module URL', () => {
    const moduleRefsUrl = pathToFileURL(
      path.join(process.cwd(), 'server', 'utils', 'moduleRefs.ts'),
    ).href;
    const dir = moduleDirectory(moduleRefsUrl);
    expect(dir.replace(/\\/g, '/')).toMatch(/server\/utils$/);
  });

  it('moduleDirectory falls back when meta URL is invalid (bundled CJS)', () => {
    const dir = moduleDirectory('not-a-valid-url');
    expect(typeof dir).toBe('string');
    expect(dir.length).toBeGreaterThan(0);
  });

  it('moduleRequire loads package.json from project root without meta URL', () => {
    const req = moduleRequire(undefined);
    const pkg = req('./package.json') as { name?: string };
    expect(pkg.name).toBeTruthy();
  });

  it('isExecutedDirectly is false when bundled server is the entry', () => {
    expect(isExecutedDirectly(undefined, path.join(process.cwd(), 'dist', 'server.cjs'))).toBe(false);
  });

  it('isExecutedDirectly is true for migrate CLI entry', () => {
    expect(
      isExecutedDirectly(undefined, path.join(process.cwd(), 'server', 'db', 'migrate.ts')),
    ).toBe(true);
  });
});
