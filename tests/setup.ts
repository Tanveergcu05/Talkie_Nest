import { beforeEach, beforeAll } from 'vitest';
import { resetMemoryStoreForTests, setUseMemoryStoreForTests } from '../server/store/memory.js';
import { resetLoginLockoutsForTests } from '../server/services/authService.js';

beforeAll(() => {
  process.env.ALLOW_DEV_COIN_LOAD ??= '1';
  process.env.ALLOW_DEV_PURCHASES ??= '1';
  process.env.ALLOW_DEV_OTP ??= '1';
  process.env.ALLOW_DEV_AI_ECHO ??= '1';
  setUseMemoryStoreForTests(true);
});

beforeEach(() => {
  resetMemoryStoreForTests();
  resetLoginLockoutsForTests();
});
