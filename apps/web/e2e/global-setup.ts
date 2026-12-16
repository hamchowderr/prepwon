import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

const APP = join(import.meta.dirname, "..");
const STANDALONE = join(APP, ".next/standalone/apps/web");

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => (typeof address === "object" && address ? resolve(address.port) : reject()));
    });
  });
}

async function waitForServer(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Server at ${url} did not start within ${timeoutMs} ms`);
}

export default async function globalSetup() {
  if (!process.env.E2E_SKIP_BUILD) {
    const build = spawnSync("npx", ["next", "build"], { cwd: APP, stdio: "inherit" });
    if (build.status !== 0) throw new Error("next build failed");
  }
  if (!existsSync(join(STANDALONE, "server.js"))) throw new Error("No standalone build: run next build first");
  // The standalone server serves static assets only from beside itself.
  cpSync(join(APP, ".next/static"), join(STANDALONE, ".next/static"), { recursive: true });
  cpSync(join(APP, "public"), join(STANDALONE, "public"), { recursive: true });

  const port = await freePort();
  const server = spawn(process.execPath, ["server.js"], {
    cwd: STANDALONE,
    env: { ...process.env, PORT: String(port), HOSTNAME: "127.0.0.1" },
    stdio: "ignore",
  });
  process.env.BASE_URL = `http://127.0.0.1:${port}`;
  try {
    await waitForServer(process.env.BASE_URL, 30_000);
  } catch (error) {
    server.kill();
    throw error;
  }
  return () => {
    server.kill();
  };
}
