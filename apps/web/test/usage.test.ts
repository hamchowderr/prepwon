import { describe, expect, it, vi } from "vitest";
import { loadUsage, usageLine } from "@/lib/server/usage";

const env = { PREPWON_API_URL: "https://api.example" };

describe("this month's use", () => {
  it("reads it from the API server with the rep's cookie, or nothing when it is off", async () => {
    const view = { month: "2026-12", resetsOn: "January 1", items: [{ kind: "research_runs", used: 3, limit: 50 }] };
    const fetcher = vi.fn(async () => Response.json(view));
    expect(await loadUsage("org_1", "c=1", env, fetcher)).toEqual(view);
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/org_1/usage", expect.objectContaining({ headers: { cookie: "c=1" } }));
    expect(await loadUsage("org_1", null, {}, vi.fn())).toBeNull();
    expect(await loadUsage("org_1", null, env, vi.fn(async () => Response.json({}, { status: 503 })))).toBeNull();
  });

  it("says how much is used of each cap", () => {
    expect(usageLine({ kind: "bot_minutes", used: 120.4, limit: 600 })).toEqual({ text: "120 of 600", share: 120.4 / 600, full: false });
    expect(usageLine({ kind: "model_tokens", used: 1_250_000, limit: 5_000_000 })).toEqual({ text: "1.3M of 5M", share: 0.25, full: false });
    expect(usageLine({ kind: "research_runs", used: 50, limit: 50 })).toEqual({ text: "50 of 50", share: 1, full: true });
    expect(usageLine({ kind: "research_runs", used: 0, limit: 0 })).toEqual({ text: "0 of 0", share: 1, full: true });
    expect(usageLine({ kind: "research_runs", used: 7, limit: null })).toEqual({ text: "7 · No Cap", share: null, full: false });
  });
});

describe("the usage panel", () => {
  it("shows the reset day the server sends, as the server words it", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { UsagePanel } = await import("@/app/app/(main)/settings/usage-panel");
    // The server's summary() sends "January 1" (apps/server/test/usage.test.ts); reading it as an ISO date crashed Settings.
    const html = renderToStaticMarkup(
      createElement(UsagePanel, { usage: { month: "2026-12", resetsOn: "January 1", items: [{ kind: "research_runs", used: 3, limit: 50 }] } }),
    );
    expect(html).toContain("Resets January 1");
  });
});
