import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke test of the built site. `e2e/global-setup.ts` builds the app (skip with
 * E2E_SKIP_BUILD=1), starts the standalone server on a free port and stops it after.
 * CHROMIUM_PATH points at an already-installed Chromium when Playwright's own is absent.
 */
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  use: { trace: "off" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          // Three pretend microphones, allowed without asking.
          args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
          ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
        },
      },
    },
  ],
});
