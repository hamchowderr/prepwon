import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['test/global-setup.ts'],
    // turbo runs every package's tests at once; half the cores each keeps the whole check within memory.
    maxWorkers: '50%',
  },
});
