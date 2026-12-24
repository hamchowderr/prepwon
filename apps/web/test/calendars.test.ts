import { describe, expect, it, vi } from "vitest";
import { isPlatform, isSkipScope } from "@/lib/calendars";
import { finishConnect, loadCalendars, loadEvents, removeCalendar, setSales, setSkip, startConnect } from "@/lib/server/calendars";

const env = { PREPWON_API_URL: "https://api.example" };
const view = {
  platforms: ["google_calendar"],
  calendars: [{ id: "cal_1", userId: "u1", mine: true, platform: "google_calendar", email: "rep@agency.example", status: "connected" }],
};

describe("reading a rep's calendars", () => {
  it("asks the API server with the rep's cookie", async () => {
    const fetcher = vi.fn(async () => Response.json(view));
    expect(await loadCalendars("org_1", "c=1", env, fetcher)).toEqual({ view });
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/org_1/calendars", expect.objectContaining({ method: "GET", headers: { cookie: "c=1" } }));
  });

  it("is null when there is no API server or it has no calendar sign-in", async () => {
    expect(await loadCalendars("org_1", null, {}, vi.fn())).toBeNull();
    const off = vi.fn(async () => Response.json({ error: "unavailable" }, { status: 503 }));
    expect(await loadCalendars("org_1", null, env, off)).toBeNull();
  });

  it("gives a plain error when the server fails", async () => {
    const broken = vi.fn(async () => new Response("oops", { status: 500 }));
    expect(await loadCalendars("org_1", null, env, broken)).toEqual({ error: "Your calendars could not be read. Try again in a moment." });
  });

  it("reads one calendar's meetings", async () => {
    const events = [{ id: "ev1", title: "Intro", startAt: "2026-12-18T19:00:00Z", endAt: "2026-12-18T19:30:00Z", meetingUrl: null, guests: [], decision: { record: false, reason: "no_link" }, bot: null }];
    const fetcher = vi.fn(async () => Response.json({ events }));
    expect(await loadEvents("org_1", "cal_1", "c=1", env, fetcher)).toEqual(events);
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/org_1/calendars/cal_1/events", expect.anything());
  });
});

describe("connecting and disconnecting", () => {
  it("starts the sign-in for a platform and returns the provider's address", async () => {
    const fetcher = vi.fn(async () => Response.json({ url: "https://accounts.google.com/o/oauth2/v2/auth?state=x" }));
    expect(await startConnect("org_1", "google_calendar", "c=1", env, fetcher)).toEqual({ url: "https://accounts.google.com/o/oauth2/v2/auth?state=x" });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.example/orgs/org_1/calendars/connect",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ platform: "google_calendar" }) }),
    );
  });

  it("refuses a sign-in address that is not https", async () => {
    const fetcher = vi.fn(async () => Response.json({ url: "javascript:alert(1)" }));
    expect(await startConnect("org_1", "google_calendar", null, env, fetcher)).toHaveProperty("error");
  });

  it("finishes a sign-in with the signed-in person's session, and only calls it connected when the server does", async () => {
    const fetcher = vi.fn(async () => Response.json({ connected: true }));
    expect(await finishConnect("org_1.s", "code", "c=1", env, fetcher)).toBe("connected");
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.example/calendar/oauth/finish",
      expect.objectContaining({ method: "POST", headers: expect.objectContaining({ cookie: "c=1" }), body: JSON.stringify({ state: "org_1.s", code: "code" }) }),
    );
    expect(await finishConnect("org_1.s", "code", "c=2", env, vi.fn(async () => Response.json({ connected: false })))).toBe("failed");
    expect(await finishConnect("org_1.s", "code", null, env, vi.fn(async () => new Response(null, { status: 401 })))).toBe("failed");
    const unused = vi.fn();
    expect(await finishConnect("org_1.s", null, "c=1", env, unused)).toBe("failed");
    expect(unused).not.toHaveBeenCalled();
  });

  it("deletes a calendar, and says so plainly when it is already gone", async () => {
    const ok = vi.fn(async () => new Response(null, { status: 204 }));
    expect(await removeCalendar("org_1", "cal_1", "c=1", env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenCalledWith("https://api.example/orgs/org_1/calendars/cal_1", expect.objectContaining({ method: "DELETE" }));
    const gone = vi.fn(async () => Response.json({ error: "not_found" }, { status: 404 }));
    expect(await removeCalendar("org_1", "cal_1", null, env, gone)).toEqual({ error: "That calendar is not connected any more." });
  });

  it("skips a meeting or its series, and undoes it, on the API server", async () => {
    const ok = vi.fn(async () => Response.json({ ok: true }));
    expect(await setSkip("org_1", "cal_1", "ev 1", "series", true, "c=1", env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenCalledWith(
      "https://api.example/orgs/org_1/calendars/cal_1/events/ev%201/skip",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ scope: "series" }) }),
    );
    expect(await setSkip("org_1", "cal_1", "ev1", "event", false, null, env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenLastCalledWith("https://api.example/orgs/org_1/calendars/cal_1/events/ev1/skip", expect.objectContaining({ method: "DELETE" }));
    const gone = vi.fn(async () => Response.json({ error: "not_found" }, { status: 404 }));
    expect(await setSkip("org_1", "cal_1", "ev1", "event", true, null, env, gone)).toEqual({ error: "That meeting is no longer on your calendar." });
    expect(isSkipScope("series")).toBe(true);
    expect(isSkipScope("all")).toBe(false);
  });

  it("marks a meeting a sales call or not, or back to the guess", async () => {
    const ok = vi.fn(async () => Response.json({ ok: true }));
    expect(await setSales("org_1", "cal_1", "ev 1", { sales: true }, "c=1", env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenCalledWith(
      "https://api.example/orgs/org_1/calendars/cal_1/events/ev%201/sales",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ sales: true }) }),
    );
    expect(await setSales("org_1", "cal_1", "ev1", { sales: null }, null, env, ok)).toEqual({ ok: true });
    expect(ok).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ body: JSON.stringify({ sales: null }) }));
    const gone = vi.fn(async () => Response.json({ error: "not_found" }, { status: 404 }));
    expect(await setSales("org_1", "cal_1", "ev1", { sales: false }, null, env, gone)).toEqual({ error: "That meeting is no longer on your calendar." });
  });

  it("knows the two platforms only", () => {
    expect(isPlatform("google_calendar")).toBe(true);
    expect(isPlatform("microsoft_outlook")).toBe(true);
    expect(isPlatform("zoom")).toBe(false);
  });
});
