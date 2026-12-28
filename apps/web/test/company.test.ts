import { describe, expect, it, vi } from "vitest";
import { approveCompany, canReadWebsite, keepResearch, readCompany, researchCompany, waitingDraft } from "@/lib/server/company";

const env = { PREPWON_API_URL: "https://api.example" };
const draft = { website: "https://a.example", summary: "S", audience: "A", services: [] };
const answers = (...all: [number, unknown][]) => {
  const left = [...all];
  return vi.fn<typeof fetch>(async () => {
    const [status, body] = left.shift()!;
    return Response.json(body, { status });
  });
};

describe("what the company sells", () => {
  it("needs an API server", () => {
    expect(canReadWebsite({})).toBe(false);
    expect(canReadWebsite(env)).toBe(true);
  });

  it("offers a draft only while nobody approved it", async () => {
    const get = (profile: unknown, status = 200) => waitingDraft("o1", "c=1", env, answers([status, profile]));
    expect(await get({ draft, approved: null, draftedAt: "2026-12-01", approvedAt: null })).toEqual(draft);
    expect(await get({ draft, approved: draft, draftedAt: "2026-12-01", approvedAt: "2026-12-02" })).toBeNull();
    expect(await get({ draft, approved: draft, draftedAt: "2026-12-03", approvedAt: "2026-12-02" })).toEqual(draft);
    expect(await get({ draft: null, approved: null })).toBeNull();
    expect(await get({}, 503)).toBeNull();
  });

  it("reads the website, or says it could not", async () => {
    const ok = answers([201, { draft }]);
    expect(await readCompany("o1", "c=1", env, ok)).toEqual({ draft });
    expect(ok).toHaveBeenCalledWith("https://api.example/orgs/o1/company/draft", expect.objectContaining({ method: "POST", body: "{}" }));
    expect(await readCompany("o1", "c=1", env, answers([502, {}]))).toEqual({ error: expect.stringContaining("couldn't read your website") });
  });

  it("researches a website before setup, and treats any trouble as not read", async () => {
    const ok = answers([202, { status: "reading", draft: null }], [200, { status: "ready", draft }]);
    expect(await researchCompany("a.example", "c=1", true, env, ok)).toEqual({ status: "reading" });
    expect(await researchCompany("a.example/x?y", "c=1", false, env, ok)).toEqual({ status: "ready", draft });
    expect(ok.mock.calls.map((c) => [c[1]!.method, String(c[0])])).toEqual([
      ["POST", "https://api.example/company/research"],
      ["GET", "https://api.example/company/research?website=a.example%2Fx%3Fy"],
    ]);
    expect(await researchCompany("a.example", null, true, env, answers([503, {}]))).toEqual({ status: "failed" });
    expect(await researchCompany("a.example", null, false, env, answers([200, { status: "none", draft: null }]))).toEqual({ status: "failed" });
  });

  it("keeps what was found, in the words the owner confirmed", async () => {
    const found = { ...draft, services: [{ name: "N", does: "D", lever: "conv", source: "https://a.example/s" }] };
    const ok = answers([201, { draft: found }], [200, {}]);
    await keepResearch("o1", "c=1", { summary: "Mine", audience: "Roofers" }, env, ok);
    expect(ok.mock.calls.map((c) => [String(c[0]), JSON.parse(String(c[1]!.body))])).toEqual([
      ["https://api.example/orgs/o1/company/draft", { found: true }],
      ["https://api.example/orgs/o1/company", { summary: "Mine", audience: "Roofers", services: found.services }],
    ]);
    const none = answers([404, {}]);
    await keepResearch("o1", "c=1", { summary: "Mine", audience: "Roofers" }, env, none);
    expect(none).toHaveBeenCalledTimes(1);
  });

  it("approves only an edit that saved", async () => {
    const edit = { summary: "S", audience: "A", services: [] };
    const ok = answers([200, {}], [200, {}]);
    expect(await approveCompany("o1", "c=1", edit, env, ok)).toBeNull();
    expect(ok.mock.calls.map((c) => [c[1]!.method, String(c[0])])).toEqual([
      ["PUT", "https://api.example/orgs/o1/company"],
      ["POST", "https://api.example/orgs/o1/company/approve"],
    ]);
    const refused = answers([400, {}]);
    expect(await approveCompany("o1", "c=1", edit, env, refused)).toContain("didn't save");
    expect(refused).toHaveBeenCalledTimes(1);
    expect(await approveCompany("o1", "c=1", edit, env, answers([200, {}], [500, {}]))).toContain("didn't save");
  });
});
