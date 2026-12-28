import { describe, expect, it, vi } from "vitest";
import { disconnectFluentCrm, finishFluentCrm, FLUENTCRM_BACK, type FluentCrmSetup, fluentCrmState, startFluentCrm } from "@/lib/server/fluentcrm";

const HOME = "https://crm.agency.example";
const BASE = "https://app.example.com";

/** One company against a WordPress site that keeps its application passwords in `live`. */
function setup(over: Partial<FluentCrmSetup> = {}) {
  const live = new Set<string>();
  const site = { up: true, manager: true };
  let saved: { site: string; access: string; connectedAt: string } | null = null;
  const fetchImpl: typeof fetch = async (input, init) => {
    if (!site.up) throw new Error("connect ETIMEDOUT");
    const path = new URL(String(input)).pathname.replace("/wp-json", "");
    if (path === "/") return Response.json({ url: HOME, home: HOME, namespaces: ["fluent-crm/v2"], authentication: { "application-passwords": { endpoints: { authorization: `${HOME}/wp-admin/authorize-application.php` } } } });
    const used = Buffer.from(new Headers(init?.headers).get("authorization")!.slice(6), "base64").toString().split(":")[1]!;
    if (!live.has(used)) return new Response("{}", { status: 401 });
    if (path.endsWith("/introspect")) return Response.json({ uuid: used });
    if (init?.method === "DELETE") return live.delete(path.split("/").pop()!), Response.json({});
    if (init?.method === "POST") return live.add("kept"), Response.json({ password: "kept" }, { status: 201 });
    if (!site.manager) return new Response("{}", { status: 403 });
    return Response.json({ fields: [], subscribers: { data: [] } });
  };
  const s: FluentCrmSetup = {
    orgId: "org1",
    userId: "u1",
    secret: "s".repeat(40),
    fetch: fetchImpl,
    store: {
      get: async () => saved,
      save: async (at, access) => void (saved = { site: at, access, connectedAt: "2026-12-23T18:00:00Z" }),
      remove: async () => void (saved = null),
    },
    ...over,
  };
  return { s, live, site, saved: () => saved };
}

async function approved(t: ReturnType<typeof setup>, over: Record<string, string> = {}) {
  const { url, cookie } = await startFluentCrm(t.s, "crm.agency.example", BASE);
  t.live.add("given");
  const back = new URL(new URL(url).searchParams.get("success_url")!);
  for (const [k, v] of Object.entries({ site_url: HOME, user_login: "owner", password: "given", ...over })) back.searchParams.set(k, v);
  return { params: back.searchParams, cookie, back };
}

describe("connecting FluentCRM", () => {
  it("comes back to Prepwon, swaps the password, and keeps only an encrypted one", async () => {
    const t = setup();
    const { params, cookie, back } = await approved(t);
    expect(back.origin + back.pathname).toBe(BASE + FLUENTCRM_BACK);
    expect(cookie).not.toContain(params.get("state"));
    expect(await finishFluentCrm(t.s, params, cookie)).toBeNull();
    expect([...t.live]).toEqual(["kept"]);
    expect(t.saved()!.site).toBe(HOME);
    expect(t.saved()!.access).not.toMatch(/kept|owner/);
    expect(await fluentCrmState(t.s)).toMatchObject({ provider: "fluentcrm", state: "connected", site: HOME });
  });

  it("takes only the return this owner started, for this company, in time, from that site", async () => {
    const t = setup();
    const { params, cookie } = await approved(t);
    const with_ = (k: string, v: string) => new URLSearchParams([...[...params].filter(([key]) => key !== k), [k, v]]);
    expect(await finishFluentCrm(t.s, params, undefined)).toBe("expired");
    expect(await finishFluentCrm(t.s, with_("state", "other"), cookie)).toBe("expired");
    expect(await finishFluentCrm({ ...t.s, userId: "u2" }, params, cookie)).toBe("expired");
    expect(await finishFluentCrm({ ...t.s, orgId: "org2" }, params, cookie)).toBe("expired");
    expect(await finishFluentCrm(t.s, params, cookie, Date.now() + 16 * 60_000)).toBe("expired");
    expect(await finishFluentCrm(t.s, with_("site_url", "https://else.example"), cookie)).toBe("rejected");
    expect(await finishFluentCrm(t.s, with_("success", "false"), cookie)).toBe("declined");
    expect(t.saved()).toBeNull();
  });

  it("saves nothing and leaves no password behind when the user can't manage FluentCRM", async () => {
    const t = setup();
    t.site.manager = false;
    const { params, cookie } = await approved(t);
    expect(await finishFluentCrm(t.s, params, cookie)).toBe("permission");
    expect(t.saved()).toBeNull();
    expect(t.live.size).toBe(0);
  });
});

describe("a connected FluentCRM", () => {
  it("is connected only while the site answers with its access", async () => {
    const t = setup();
    expect(await fluentCrmState(t.s)).toEqual({ provider: "fluentcrm", state: "not-connected" });
    const { params, cookie } = await approved(t);
    await finishFluentCrm(t.s, params, cookie);
    t.site.up = false;
    expect(await fluentCrmState(t.s)).toMatchObject({ state: "needs-attention", problem: "no-answer" });
    t.site.up = true;
    // Another secret can't open it.
    expect(await fluentCrmState({ ...t.s, secret: "x".repeat(40) })).toMatchObject({ state: "needs-attention", problem: undefined });
    t.live.clear();
    expect(await fluentCrmState(t.s)).toMatchObject({ state: "needs-attention", problem: undefined });
  });

  it("disconnects on the site and here, and here alone when the site is gone", async () => {
    const t = setup();
    const log = vi.spyOn(console, "error");
    for (const up of [true, false]) {
      const { params, cookie } = await approved(t);
      await finishFluentCrm(t.s, params, cookie);
      t.site.up = up;
      await disconnectFluentCrm(t.s);
      expect(t.saved()).toBeNull();
      expect(t.live.size).toBe(up ? 0 : 1);
    }
    expect(log).not.toHaveBeenCalled();
  });
});
