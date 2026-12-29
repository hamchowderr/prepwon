import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { closeSync, cpSync, existsSync, mkdtempSync, openSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { startApiStub } from "./api-stub";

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

/**
 * Deletes the run's data folder. The API stand-in opened databases in this process, and libsql
 * 0.5.29 keeps a closed database's file open until garbage collection (tursodatabase/libsql-js#228),
 * which Windows will not delete. So each try collects garbage first.
 */
async function removeData(dir: string): Promise<void> {
  setFlagsFromString("--expose-gc");
  const gc = runInNewContext("gc") as () => void;
  for (let left = 200; ; left--) {
    gc();
    await new Promise((r) => setTimeout(r, 10));
    try {
      return rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      if (left === 0) throw error;
    }
  }
}

export default async function globalSetup() {
  if (!process.env.E2E_SKIP_BUILD) {
    // Run Next's own CLI with this Node: "npx" is a .cmd file on Windows, which spawnSync cannot start without a shell.
    const next = join(APP, "../../node_modules/next/dist/bin/next");
    const build = spawnSync(process.execPath, [next, "build"], { cwd: APP, stdio: "inherit", env: { ...process.env, PREPWON_FAKE_VOICE: "1" } });
    if (build.status !== 0) throw new Error("next build failed");
  }
  if (!existsSync(join(STANDALONE, "server.js"))) throw new Error("No standalone build: run next build first");
  // The standalone server serves static assets only from beside itself.
  cpSync(join(APP, ".next/static"), join(STANDALONE, ".next/static"), { recursive: true });
  cpSync(join(APP, "public"), join(STANDALONE, "public"), { recursive: true });

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  // A fresh control database and org folder per run; sign-in codes go to a mailbox file the tests read.
  const data = mkdtempSync(join(tmpdir(), "prepwon-e2e-"));
  const mailbox = join(data, "mailbox.jsonl");
  const log = openSync(join(data, "server.log"), "a");
  // Live calls come from the API server; a stand-in replays a recorded call.
  const api = await startApiStub(base);
  process.env.PREPWON_E2E_API = api.url;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    BETTER_AUTH_URL: base,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    PREPWON_CONTROL_DB_URL: `file:${join(data, "control.db")}`,
    PREPWON_DATA_DIR: join(data, "orgs"),
    PREPWON_TEST_MAILBOX: mailbox,
    PREPWON_API_URL: api.url,
    GRAVATAR_URL: api.url,
    SITE_ICON_URL: api.url,
    // CRM and payment sign-ins go to the stand-in too, never to Composio.
    COMPOSIO_API_KEY: "test",
    COMPOSIO_BASE_URL: api.url,
    COMPOSIO_ALLOW_INSECURE_HTTP: "1",
    COMPOSIO_TOOLKIT_VERSION_HIGHLEVEL_LOCATION: "20261216_00",
    ...Object.fromEntries(["GOHIGHLEVEL", "HUBSPOT", "SALESFORCE", "STRIPE"].map((p) => [`COMPOSIO_AUTH_CONFIG_${p}`, `ac_${p.toLowerCase()}`])),
    // Most tests sign up fresh emails; waitlist.spec.ts checks the closed-beta screens.
    PREPWON_SIGN_UPS: "open",
    // beta-admin.spec.ts signs up as this admin to run the waitlist.
    PREPWON_ADMIN_EMAILS: "beta-admin@agency.example",
  };
  // Sign-in codes go to the mailbox file, never out by email.
  delete env.TOSEND_API_KEY;
  const server = spawn(process.execPath, ["server.js"], { cwd: STANDALONE, env, stdio: ["ignore", log, log] });
  const exited = new Promise((resolve) => server.once("exit", resolve));
  // Windows cannot delete the data folder while the server or its log is open.
  async function stop() {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill();
      await exited;
    }
    closeSync(log);
    await api.close();
  }
  process.env.BASE_URL = base;
  process.env.PREPWON_TEST_MAILBOX = mailbox;
  // Tests that need bookings write them into this folder's databases, as the booking workflow would.
  process.env.PREPWON_E2E_DATA = data;
  try {
    await waitForServer(process.env.BASE_URL, 30_000);
  } catch (error) {
    await stop();
    console.error(`Server log: ${join(data, "server.log")}`);
    throw error;
  }
  return async () => {
    await stop();
    if (!process.env.E2E_KEEP_DATA) await removeData(data);
  };
}
