import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Lets removeDir (test/helpers.ts) collect closed libSQL statements before deleting their files.
  test: {
    execArgv: ['--expose-gc'],
    // turbo runs every package's tests at once; half the cores each keeps the whole check within memory.
    maxWorkers: '50%',
  },
});
