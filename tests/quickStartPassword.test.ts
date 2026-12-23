import { randomBytes } from 'crypto';
import { expect, it } from 'vitest';
import { generateQuickStartPassword } from '../mobile/src/utils/quickStartPassword';
import { validatePassword } from '../server/utils/passwordPolicy.js';

it('the server accepts every password that Quick Start makes', () => {
  const passwords = Array.from({ length: 2000 }, () => generateQuickStartPassword(randomBytes));
  expect(passwords.filter((p) => validatePassword(p) !== null || p.length !== 10)).toEqual([]);
  expect(new Set(passwords).size).toBe(2000);
});
