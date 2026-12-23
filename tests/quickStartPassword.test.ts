import { randomBytes } from 'crypto';
import { expect, it, vi } from 'vitest';
import { validatePassword } from '../server/utils/passwordPolicy.js';

vi.mock('../mobile/node_modules/expo-crypto', () => ({
  getRandomBytes: (count: number) => new Uint8Array(randomBytes(count)),
}));

it('the server accepts every password that Quick Start makes', async () => {
  const { generateQuickStartPassword } = await import('../mobile/src/utils/quickStartPassword');
  const passwords = Array.from({ length: 2000 }, generateQuickStartPassword);
  expect(passwords.filter((p) => validatePassword(p) !== null || p.length !== 10)).toEqual([]);
  expect(new Set(passwords).size).toBe(2000);
});
