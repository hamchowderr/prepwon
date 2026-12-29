import { defineConfig } from '@playwright/test';

/** Opens the real app on the built web app (E2E_SKIP_BUILD=1 uses the last build). */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: '../web/e2e/global-setup.ts',
  // One app at a time: windows take the focus from each other.
  workers: 1,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? 'github' : 'list',
  use: { trace: 'off' },
});
