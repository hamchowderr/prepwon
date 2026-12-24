import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // The workflow tests run several agent calls against AIMock in one hook.
    testTimeout: 30_000,
    hookTimeout: 120_000,
    // turbo runs every package's tests at once; half the cores each keeps the whole check within memory.
    maxWorkers: '50%',
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/setup.ts'],
  },
});
