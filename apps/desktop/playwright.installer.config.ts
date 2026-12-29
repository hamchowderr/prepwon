import { defineConfig } from '@playwright/test';

/** Installs, updates and removes the built app on this Windows computer. It needs the two versions `installer.spec.ts` names. */
export default defineConfig({ testDir: './installer', workers: 1, forbidOnly: !!process.env.CI, reporter: 'list' });
