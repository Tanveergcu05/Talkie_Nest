import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Root CI does not install mobile/Expo. Importing mobile/*.ts must not
  // walk into mobile/tsconfig.json (extends expo/tsconfig.base).
  esbuild: {
    tsconfigRaw: {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        jsx: 'react-jsx',
        isolatedModules: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
    pool: 'forks',
    isolate: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
