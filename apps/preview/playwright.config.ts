import { cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const PORT = 3950;

// Next's standalone server serves the browser files only from beside itself.
if (!process.env.TEST_WORKER_INDEX) {
  const web = fileURLToPath(new URL('../web/', import.meta.url));
  cpSync(`${web}.next/static`, `${web}.next/standalone/apps/web/.next/static`, { recursive: true });
  cpSync(`${web}public`, `${web}.next/standalone/apps/web/public`, { recursive: true });
}

/**
 * Walks the preview as a person would. Build the web app first with
 * PREPWON_FAKE_VOICE=1, which is how the preview's own image builds it.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? 'github' : 'list',
  use: { trace: 'off', baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: 'node build.mjs && node dist/main.mjs',
    url: `http://localhost:${PORT}/preview/health`,
    timeout: 60_000,
    env: { PORT: String(PORT) },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
          ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
        },
      },
    },
  ],
});
