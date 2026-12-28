import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Lets removeDir collect closed libSQL statements before deleting their files.
    execArgv: ['--expose-gc'],
  },
});
