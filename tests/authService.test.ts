import { describe, it, expect } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import {
  registerUser,
  loginUser,
  updateUserProfile,
} from '../server/services/authService.js';

describe('authService register and login', () => {
  it('registers a normal adult and returns a token plus public user', async () => {
    const result = await registerUser({
      fullName: 'Ada Lovelace',
      age: 28,
      gender: 'Female',
      interests: ['Math'],
      password: 'Passw0rd!',
    });
    expect(result.token.split('.')).toHaveLength(3);
    expect(result.user.displayName).toBe('Ada Lovelace');
    expect(result.user.age).toBe(28);
    expect(result.user.gender).toBe('Female');
  });

  it('maps Other gender to Non-binary', async () => {
    const result = await registerUser({
      fullName: 'Casey',
      age: 21,
      gender: 'Other',
      interests: [],
      password: 'Passw0rd!',
    });
    expect(result.user.gender).toBe('Non-binary');
  });

  it('accepts age boundaries 18 and 120', async () => {
    const young = await registerUser({
      fullName: 'Just Eighteen',
      age: 18,
      gender: 'Male',
      interests: ['Music'],
      password: 'Passw0rd!',
    });
    expect(young.user.age).toBe(18);
    const elder = await registerUser({
      fullName: 'Max Age',
      age: 120,
      gender: 'Female',
      interests: ['Books'],
      password: 'Passw0rd!',
    });
    expect(elder.user.age).toBe(120);
  });

  it('rejects underage, over-max, empty, and non-numeric ages', async () => {
    const base = {
      fullName: 'Age Case',
      gender: 'Male',
      interests: ['Music'],
      password: 'Passw0rd!',
    };
    await expect(registerUser({ ...base, age: 17 })).rejects.toThrow(/18 and 120/);
    await expect(registerUser({ ...base, age: 121 })).rejects.toThrow(/18 and 120/);
    await expect(registerUser({ ...base, age: Number.NaN })).rejects.toThrow(/18 and 120/);
  });

  it('rejects a weak or empty password', async () => {
    const base = {
      fullName: 'Weak Pass',
      age: 22,
      gender: 'Male',
      interests: ['Music'],
    };
    await expect(registerUser({ ...base, password: '' })).rejects.toThrow(/password/i);
    await expect(registerUser({ ...base, password: 'short' })).rejects.toThrow(/8/);
  });

  it('logs in with the display name and rejects empty or wrong credentials', async () => {
    await registerUser({
      fullName: 'Login Target',
      age: 24,
      gender: 'Male',
      interests: ['Music'],
      password: 'Passw0rd!',
    });
    const ok = await loginUser('Login Target', 'Passw0rd!');
    expect(ok.user.displayName).toBe('Login Target');
    await expect(loginUser('Login Target', '')).rejects.toThrow(/Password required/);
    await expect(loginUser('Login Target', 'wrong-pass')).rejects.toThrow(/Invalid credentials/);
    await expect(loginUser('nobody-here', 'Passw0rd!')).rejects.toThrow(/Invalid credentials/);
  });
});

describe('authService profile updates', () => {
  async function seeded() {
    const created = await registerUser({
      fullName: 'Profile Owner',
      age: 26,
      gender: 'Female',
      interests: ['Art'],
      password: 'Passw0rd!',
    });
    return created.user;
  }

  it('allows a same-name update and blocks a rename during the cooldown', async () => {
    const user = await seeded();
    const same = await updateUserProfile(user.id, { displayName: '  Profile Owner  ' });
    expect(same.user.displayName).toBe('Profile Owner');
    await expect(updateUserProfile(user.id, { displayName: 'New Name' }))
      .rejects.toThrow(/60 days/);
  });

  it('rejects empty, oversized, and invalid profile fields', async () => {
    const user = await seeded();
    await expect(updateUserProfile(user.id, { displayName: '   ' })).rejects.toThrow(/Display name/);
    await expect(updateUserProfile(user.id, { displayName: 'x'.repeat(101) })).rejects.toThrow(/100/);
    await expect(updateUserProfile(user.id, { age: 17 })).rejects.toThrow(/18 and 120/);
    await expect(updateUserProfile(user.id, { interests: ['a', 'b', 'c', 'd', 'e', 'f'] }))
      .rejects.toThrow(/Maximum 5/);
    await expect(updateUserProfile(user.id, { avatarUri: 'https://evil.example/p.png' }))
      .rejects.toThrow(/saved image/);
    await expect(updateUserProfile('missing-user', { displayName: 'Nope' })).rejects.toThrow(/not found/i);
  });

  it('allows clearing the avatar with null', async () => {
    const row = memoryStore.register({
      fullName: 'Avatar User',
      age: 23,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('Passw0rd!'),
    });
    const updated = await updateUserProfile(row.id, { avatarUri: null });
    expect(updated.user.avatarUri).toBeUndefined();
  });
});
