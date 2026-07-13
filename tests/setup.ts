import { beforeEach, beforeAll } from 'vitest';
import { resetMemoryStoreForTests, setUseMemoryStoreForTests } from '../server/store/memory.js';

beforeAll(() => {
  setUseMemoryStoreForTests(true);
});

beforeEach(() => {
  resetMemoryStoreForTests();
});
