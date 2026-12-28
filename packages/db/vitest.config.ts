import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // turbo runs every package's tests at once; half the cores each keeps the whole check within memory.
    maxWorkers: '50%',
  },
});
