import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // Tests must never touch the development database or Redis.
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL
        || 'postgresql://talkienest:talkienest@localhost:5432/talkienest_test',
      REDIS_URL: process.env.TEST_REDIS_URL || 'redis://localhost:6379/15',
    },
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
