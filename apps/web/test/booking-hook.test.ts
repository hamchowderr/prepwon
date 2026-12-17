import { describe, expect, it, vi } from "vitest";
import { hookFromForm, loadHook, saveHook, webhookAddress } from "@/lib/server/booking-hook";

const env = { PREPWON_API_URL: "https://api.example" };
const view = { tool: "calendly", mapping: { prospectEmail: "payload.email" }, signed: false, deliveries: [] };

function form(entries: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
}

describe("the booking webhook address", () => {
  it("points at the API server's bookings route with the key encoded, or is null without a server", () => {
    expect(webhookAddress("org_1", "a+b/c", env)).toBe("https://api.example/orgs/org_1/bookings?key=a%2Bb%2Fc");
    expect(webhookAddress("org_1", "k", {})).toBeNull();
  });
});

describe("the Send A Test form", () => {
  it("reads the tool and only the fields that were picked", () => {
    expect(hookFromForm(form({ tool: "calendly", map_prospectEmail: " payload.email ", map_website: "", map_bogus: "x" }))).toEqual({
      tool: "calendly",
      mapping: { prospectEmail: "payload.email" },
    });
  });

  it("passes a pasted signing secret on, and leaves it out when blank so the saved one stays", () => {
    expect(hookFromForm(form({ tool: "calcom", signing_secret: " whsec_abcdefgh " }))).toEqual({ tool: "calcom", mapping: {}, signingSecret: "whsec_abcdefgh" });
    expect(hookFromForm(form({ tool: "calcom", signing_secret: "" }))).toEqual({ tool: "calcom", mapping: {} });
    expect(hookFromForm(form({ tool: "calcom", signing_secret: "abc" }))).toHaveProperty("error");
  });

  it("refuses a tool that is not on the list", () => {
    expect(hookFromForm(form({ tool: "zapier" }))).toEqual({ error: "Pick the booking tool you use." });
    expect(hookFromForm(form({}))).toHaveProperty("error");
  });
});

describe("talking to the API server", () => {
  it("reads the webhook with the rep's cookie", async () => {
    const fetcher = vi.fn(async () => Response.json(view));
    expect(await loadHook("org_1", "c=1", env, fetcher)).toEqual({ view });
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/org_1/booking-hook", expect.objectContaining({ method: "GET", headers: { cookie: "c=1" } }));
  });

  it("saves with PUT and names an owner-only refusal plainly", async () => {
    const ok = vi.fn(async () => Response.json(view));
    expect(await saveHook("org_1", "c=1", { tool: "calendly", mapping: {} }, env, ok)).toEqual({ view });
    expect(ok).toHaveBeenCalledWith(
      "https://api.example/orgs/org_1/booking-hook",
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ tool: "calendly", mapping: {} }) }),
    );
    const refused = vi.fn(async () => Response.json({ error: "forbidden" }, { status: 403 }));
    expect(await saveHook("org_1", null, { tool: "calendly", mapping: {} }, env, refused)).toEqual({
      error: "Only an owner of your company can change the booking webhook.",
    });
  });

  it("gives a plain error when the server is not set up or fails", async () => {
    expect(await loadHook("org_1", null, {}, vi.fn())).toHaveProperty("error");
    const broken = vi.fn(async () => new Response("oops", { status: 500 }));
    expect(await loadHook("org_1", null, env, broken)).toEqual({ error: "The booking webhook could not be read. Try again in a moment." });
  });
});
