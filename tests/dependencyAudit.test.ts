import { describe, it, expect } from 'vitest';
import {
  validateDependencyAudit,
  PROD_RUNTIME_DEPENDENCIES,
  FRONTEND_BUILD_DEPENDENCIES,
  FORBIDDEN_UNUSED_DEPENDENCIES,
} from '../scripts/dependencyAuditRules.mjs';

describe('dependency audit classification', () => {
  it('passes for the current package manifests', () => {
    const { ok, errors } = validateDependencyAudit({ root: process.cwd() });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('keeps Express 4 / Socket.IO 4 / Expo SDK pins out of the runtime set', () => {
    expect(PROD_RUNTIME_DEPENDENCIES).toContain('express');
    expect(PROD_RUNTIME_DEPENDENCIES).toContain('socket.io');
    expect(PROD_RUNTIME_DEPENDENCIES).not.toContain('vite');
    expect(FRONTEND_BUILD_DEPENDENCIES).toContain('vite');
    expect(FORBIDDEN_UNUSED_DEPENDENCIES).toEqual(expect.arrayContaining(['motion', 'autoprefixer']));
  });

  it('fails when a frontend package is classified as production', () => {
    const pkg = JSON.stringify({
      dependencies: {
        express: '^4.21.2',
        vite: '^6.2.3',
      },
      devDependencies: {},
      overrides: {},
    });
    const { ok, errors } = validateDependencyAudit({
      root: process.cwd(),
      readOverride: (rel) => {
        if (rel === 'package.json') return pkg;
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('vite'))).toBe(true);
  });

  it('fails when unused motion is reintroduced', () => {
    const pkg = JSON.stringify({
      dependencies: Object.fromEntries(PROD_RUNTIME_DEPENDENCIES.map((n) => [n, '1.0.0'])),
      devDependencies: Object.fromEntries(FRONTEND_BUILD_DEPENDENCIES.map((n) => [n, '1.0.0'])),
      overrides: { 'socket.io-parser': '4.2.7' },
    });
    const { ok, errors } = validateDependencyAudit({
      root: process.cwd(),
      readOverride: (rel) => {
        if (rel === 'package.json') {
          const parsed = JSON.parse(pkg);
          parsed.dependencies.motion = '^12.0.0';
          return JSON.stringify(parsed);
        }
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('motion'))).toBe(true);
  });
});
