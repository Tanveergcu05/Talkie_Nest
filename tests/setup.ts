import { beforeEach } from 'vitest';
import { resetMemoryStoreForTests } from '../server/store/memory.js';

beforeEach(() => {
  resetMemoryStoreForTests();
});
