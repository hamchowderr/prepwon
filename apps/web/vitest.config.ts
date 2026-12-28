import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["../../packages/db/test/global-setup.ts"],
    // turbo runs every package's tests at once; half the cores each keeps the whole check within memory.
    maxWorkers: "50%",
  },
});
