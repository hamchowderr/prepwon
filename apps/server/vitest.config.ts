import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    // turbo runs every package's tests at once; half the cores each keeps the whole check within memory.
    maxWorkers: '50%',
    globalSetup: ['../../packages/db/test/global-setup.ts', 'test/global-setup.ts'],
    setupFiles: ['test/setup.ts'],
  },
});
