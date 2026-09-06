import { beforeEach, beforeAll } from 'vitest';
import { resetMemoryStoreForTests, setUseMemoryStoreForTests } from '../server/store/memory.js';
import { resetHealthCacheForTests } from '../server/routes/health.js';

beforeAll(() => {
  setUseMemoryStoreForTests(true);
});

beforeEach(() => {
  resetMemoryStoreForTests();
  resetHealthCacheForTests();
});
