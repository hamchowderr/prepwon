import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // turbo runs every package's tests at once; half the cores each keeps a test within its time limit.
    maxWorkers: '50%',
  },
});
