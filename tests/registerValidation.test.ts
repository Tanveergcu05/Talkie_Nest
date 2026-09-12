import { describe, expect, it } from 'vitest';
import { setUseMemoryStoreForTests } from '../server/store/memory.js';
import { registerUser } from '../server/services/authService.js';
import {
  MAX_INTEREST_SELECTIONS,
  normalizeAge,
  normalizeInterests,
} from '../server/utils/validation.js';
import { createAppChecker, api, registerUser as httpRegister, TEST_PASSWORD } from './helpers/appFactory.js';

setUseMemoryStoreForTests(true);

describe('register age and interests (File 2 Phase 5)', () => {
  it('rejects under-18 ages', () => {
    expect(() => normalizeAge(17)).toThrow(/18/);
    expect(() => normalizeAge(12)).toThrow(/18/);
  });

  it('caps interests at five', () => {
    expect(() => normalizeInterests(Array.from({ length: MAX_INTEREST_SELECTIONS + 1 }, (_, i) => `Tag${i}`)))
      .toThrow(/Maximum 5/i);
    expect(normalizeInterests(['Music', 'Travel']).length).toBe(2);
  });

  it('HTTP register rejects age 16 and too many interests', async () => {
    const app = createAppChecker();
    const underage = await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'Too Young',
        age: 16,
        gender: 'Female',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    expect(underage.status).toBe(400);
    expect(String((underage.body as { error?: string }).error)).toMatch(/18/);

    const tooMany = await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'Too Many Tags',
        age: 22,
        gender: 'Male',
        interests: ['Music', 'Travel', 'Art', 'Food', 'Tech', 'Books'],
        password: TEST_PASSWORD,
      },
    });
    expect(tooMany.status).toBe(400);
    expect(String((tooMany.body as { error?: string }).error)).toMatch(/Maximum 5/i);
  });

  it('HTTP register still succeeds at 18 with five interests', async () => {
    const app = createAppChecker();
    const res = await httpRegister(app, 'Adult User', { age: 18 });
    expect(res.user.displayName).toBe('Adult User');
  });

  it('service register rejects underage even if the HTTP route is skipped', async () => {
    await expect(registerUser({
      fullName: 'Service Kid',
      age: 15,
      gender: 'Male',
      interests: ['Music'],
      password: TEST_PASSWORD,
    })).rejects.toThrow(/18/);
  });

  it('PATCH /me cannot lower age below 18', async () => {
    const app = createAppChecker();
    const { token } = await httpRegister(app, 'Age Patcher');
    const res = await api(app, 'PATCH', '/api/auth/me', { token, body: { age: 16 } });
    expect(res.status).toBe(400);
    expect(String((res.body as { error?: string }).error)).toMatch(/18/);
  });
});
