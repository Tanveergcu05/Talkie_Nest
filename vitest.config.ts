import os from 'os';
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
      ADMIN_KEY: 'test-admin-key-16ch',
      // Tests check the offline state right away; the grace period has its own test.
      RECONNECT_GRACE_SECONDS: '0',
      MEDIA_DIR: path.join(os.tmpdir(), 'talkienest-test-media'),
      REDIS_URL: process.env.TEST_REDIS_URL || 'redis://localhost:6379/15',
    },
    // Database test files take turns, so a hook may wait for the others.
    hookTimeout: 120_000,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
