import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validatePassword } from '../server/utils/passwordPolicy.js';
import { smokePassword } from '../scripts/smokePassword.mjs';
import { createAppChecker, api, TEST_PASSWORD } from './helpers/appFactory.js';

const ROOT = process.cwd();
const SMOKE_FILES = [
  'scripts/inline-api-smoke.mjs',
  'scripts/smoke-test-production.mjs',
];

describe('CI boot smoke contract (permanent)', () => {
  it('smokePassword always satisfies the live 8–12 alphanumeric policy', () => {
    for (const suffix of [1, 99, Date.now(), 'abc', '20260906123456']) {
      const password = smokePassword(suffix);
      expect(validatePassword(password), password).toBeNull();
      expect(password).toMatch(/^Pass\d{4}$/);
    }
  });

  it('smoke scripts import the shared helper and do not send forbidden passwords', () => {
    for (const rel of SMOKE_FILES) {
      const src = readFileSync(join(ROOT, rel), 'utf8');
      expect(src, rel).toContain("from './smokePassword.mjs'");
      expect(src, rel).toContain('smokePassword(');
      expect(src, rel).not.toMatch(/LaunchGate!|SmokeTest!|PayTest!|ChatTest!/);
      expect(src, rel).toMatch(/fullName:/);
    }
  });

  it('POST /api/auth/register accepts displayName as a fullName alias', async () => {
    const app = createAppChecker();
    const res = await api<{ token: string; user: { displayName: string } }>(app, 'POST', '/api/auth/register', {
      body: {
        displayName: 'Smoke Alias',
        age: 25,
        gender: 'Male',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.displayName).toBe('Smoke Alias');
  });
});
