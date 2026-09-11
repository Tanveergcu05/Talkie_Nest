import { describe, expect, it } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import {
  LOGIN_LOCKOUT_MESSAGE,
  LOGIN_MAX_FAILURES,
  loginUser,
  registerUser,
} from '../server/services/authService.js';
import { createAppChecker, api, TEST_PASSWORD } from './helpers/appFactory.js';

describe('login lockout (File 1 Phase 6 M4)', () => {
  it('locks the account after repeated wrong passwords', async () => {
    await registerUser({
      fullName: 'Lockout Target',
      age: 24,
      gender: 'Male',
      interests: ['Music'],
      password: TEST_PASSWORD,
    });

    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) {
      await expect(loginUser('Lockout Target', 'Wrong9999')).rejects.toThrow(/Invalid password/);
    }
    await expect(loginUser('Lockout Target', TEST_PASSWORD)).rejects.toThrow(LOGIN_LOCKOUT_MESSAGE);
  });

  it('returns HTTP 429 once locked', async () => {
    const app = createAppChecker();
    await api(app, 'POST', '/api/auth/register', {
      body: {
        fullName: 'Lockout Http',
        age: 24,
        gender: 'Male',
        interests: ['Music'],
        password: TEST_PASSWORD,
      },
    });
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) {
      await api(app, 'POST', '/api/auth/login', {
        body: { displayName: 'Lockout Http', password: 'Wrong9999' },
      });
    }
    const locked = await api<{ error?: string; locked?: boolean }>(app, 'POST', '/api/auth/login', {
      body: { displayName: 'Lockout Http', password: TEST_PASSWORD },
    });
    expect(locked.status).toBe(429);
    expect(locked.body.locked).toBe(true);
  });

  it('clears failures after a successful login', async () => {
    await registerUser({
      fullName: 'Lockout Recover',
      age: 24,
      gender: 'Male',
      interests: ['Music'],
      password: TEST_PASSWORD,
    });
    await expect(loginUser('Lockout Recover', 'Wrong9999')).rejects.toThrow(/Invalid password/);
    const ok = await loginUser('Lockout Recover', TEST_PASSWORD);
    expect(ok.user.displayName).toBe('Lockout Recover');
    await expect(loginUser('Lockout Recover', 'Wrong9999')).rejects.toThrow(/Invalid password/);
  });
});

describe('welcome bonus continue gate (File 1 Phase 6 M6)', () => {
  it('unlocks on mutual Continue, not via the HTTP endpoint alone', async () => {
    const a = memoryStore.register({
      fullName: 'Bonus Alice',
      age: 24,
      gender: 'Female',
      interests: ['Music'],
      passwordHash: hashPassword(TEST_PASSWORD),
    });
    const b = memoryStore.register({
      fullName: 'Bonus Bob',
      age: 24,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword(TEST_PASSWORD),
    });
    expect(memoryStore.hasUnlockedWelcome(a.id)).toBe(false);
    const chat = memoryStore.createChat(a.id, b.id, 'p2p', b, a);
    memoryStore.recordDecision(chat.roomId, a.id, 'agree');
    expect(memoryStore.hasUnlockedWelcome(a.id)).toBe(false);
    memoryStore.recordDecision(chat.roomId, b.id, 'agree');
    expect(memoryStore.hasUnlockedWelcome(a.id)).toBe(true);
    expect(memoryStore.hasUnlockedWelcome(b.id)).toBe(true);
  });

  it('does not unlock from an AI chat lock', () => {
    const a = memoryStore.register({
      fullName: 'Bonus Ai',
      age: 24,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword(TEST_PASSWORD),
    });
    const chat = memoryStore.createChat(a.id, null, 'ai_test', {
      id: 'ai',
      user_id: 'AI',
      display_name: 'AI',
      gender: 'Female',
      age: 22,
      interests: ['Music'],
      coins_balance: 0,
      has_purchased_coins: false,
      welcome_bonus_claimed: false,
      welcome_bonus_unlocked: false,
      password_hash: null,
      is_flagged: false,
      is_verified: false,
    });
    memoryStore.recordDecision(chat.roomId, a.id, 'agree');
    expect(memoryStore.hasUnlockedWelcome(a.id)).toBe(false);
  });
});
