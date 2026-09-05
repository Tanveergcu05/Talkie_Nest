import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    environmentMatchGlobs: [
      ['tests/ui/**', 'jsdom'],
    ],
    pool: 'forks',
    isolate: true,
    css: false,
  },
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, '.') },
      {
        find: /.*\.jpg$/,
        replacement: path.resolve(__dirname, 'tests/ui/assetStub.ts'),
      },
    ],
  },
});
