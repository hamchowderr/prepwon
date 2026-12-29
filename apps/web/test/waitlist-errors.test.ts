import type { BetaStore } from "@prepwon/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Services } from "@/lib/server/services";
import { tempDir } from "./helpers";

/**
 * The built app holds one copy of @prepwon/db for pages and one for API routes,
 * while the waitlist store is shared. So the store here comes from one copy of
 * the modules, and the code that reads its errors from another.
 */
const open: Services[] = [];
afterEach(() => {
  for (const svc of open.splice(0)) svc.control.close();
  vi.doUnmock("@/lib/server/services");
  vi.resetModules();
});

async function storeFromAnotherCopy(): Promise<BetaStore> {
  const dir = tempDir();
  const { startServices } = await import("@/lib/server/services");
  const svc = await startServices(
    { NODE_ENV: "test", PREPWON_CONTROL_DB_URL: `file:${dir}/control.db`, PREPWON_DATA_DIR: `${dir}/orgs`, BETTER_AUTH_URL: "http://localhost:3000" },
    async () => {},
    async () => {},
  );
  open.push(svc);
  vi.resetModules();
  return svc.beta;
}

async function join(beta: Pick<BetaStore, "join">, email: string): Promise<Response> {
  vi.doMock("@/lib/server/services", () => ({ services: async () => ({ beta }) }));
  const { POST } = await import("@/app/api/waitlist/route");
  return POST(new Request("http://app.test/api/waitlist", { method: "POST", body: JSON.stringify({ email }) }));
}

describe("waitlist errors from the other copy of the code", () => {
  it("tells someone who mistyped their email to fix it", async () => {
    const res = await join(await storeFromAnotherCopy(), "not-an-email");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/^Enter an email address/);
  });

  it("still asks them to try again when the list itself fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await join({ join: async () => Promise.reject(new Error("database down")) }, "rep@agency.example");
    expect(res.status).toBe(503);
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });

  it("shows the admin why a change was refused", async () => {
    const beta = await storeFromAnotherCopy();
    const { approveSignup } = await import("@/lib/server/beta-admin");
    const deps = { beta, sendMail: async () => {}, baseURL: "https://app.example.com", adminEmails: new Set(["boss@prepwon.example"]) };
    expect(await approveSignup(deps, "boss@prepwon.example", "ghost@agency.example")).toEqual({
      ok: false,
      error: "ghost@agency.example is not on the waitlist.",
    });
  });
});
