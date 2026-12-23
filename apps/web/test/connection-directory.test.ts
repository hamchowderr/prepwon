import { describe, expect, it } from "vitest";
import { type DirectoryInput, directory, openCard } from "@/lib/connection-directory";
import type { ConnectionState, Provider } from "@/lib/server/connections";

const off = (provider: Provider): ConnectionState => ({ provider, state: "not-connected" });
const on = (provider: Provider): ConnectionState => ({ provider, state: "connected", accountId: "ca", since: "2026-12-20T00:00:00Z", status: "ACTIVE" });
const full: DirectoryInput = {
  crm: [off("fluentcrm"), off("gohighlevel"), on("hubspot"), off("salesforce")],
  payments: [off("stripe")],
  calendars: { platforms: ["google_calendar", "microsoft_outlook"], calendars: [] },
  chat: { platforms: ["slack", "teams", "telegram", "discord"], channels: [] },
};
const none: DirectoryInput = { crm: [], payments: [], calendars: null, chat: null };
const status = (input: DirectoryInput, id: string) => directory(input).flatMap((g) => g.cards).find((c) => c.id === id)?.status.label;

describe("directory", () => {
  it("lists every tool in full rows", () => {
    expect(directory(full).map((g) => [g.id, g.cards.length])).toEqual([["calendar", 2], ["payments", 1], ["crm", 4], ["channels", 4]]);
    expect(status(full, "hubspot")).toBe("Connected");
    expect(status(full, "salesforce")).toBe("Not Connected");
  });

  it("opens Discord where the server runs it, and lists it as coming soon where it does not", () => {
    expect(status(full, "discord")).toBe("Not Connected");
    expect(openCard({ open: "discord" }, directory(full))?.id).toBe("discord");
    const without = { ...full, chat: { platforms: ["slack" as const], channels: [] } };
    expect(status(without, "discord")).toBe("Coming Soon");
    expect(openCard({ open: "discord" }, directory(without))).toBeNull();
  });

  it("leaves out what this server cannot connect", () => {
    expect(directory(none)).toEqual([]);
    const some = directory({ ...full, crm: [{ provider: "hubspot", state: "unavailable" }], chat: { platforms: ["slack"], channels: [] } });
    expect(some.map((g) => g.id)).toEqual(["calendar", "payments", "channels"]);
    expect(some.find((g) => g.id === "channels")!.cards.map((c) => c.id)).toEqual(["slack", "discord"]);
  });

  it("shows a person their own calendar's state, not a teammate's", () => {
    const calendar = { id: "c", userId: "u2", mine: false, platform: "google_calendar" as const, email: "a@b.example", status: "connected" };
    const withCalendar = (c: typeof calendar) => ({ ...full, calendars: { platforms: full.calendars!.platforms, calendars: [c] } });
    expect(status(withCalendar(calendar), "google_calendar")).toBe("Not Connected");
    expect(status(withCalendar({ ...calendar, mine: true }), "google_calendar")).toBe("Connected");
    expect(status(withCalendar({ ...calendar, mine: true, status: "disconnected" }), "google_calendar")).toBe("Needs Attention");
  });
});

describe("openCard", () => {
  const groups = directory(full);
  const open = (params: Record<string, string>) => openCard(params, groups)?.id ?? null;
  it("opens the named card, or the one a sign-in came back from", () => {
    expect(open({ open: "stripe" })).toBe("stripe");
    expect(open({ slack: "connected" })).toBe("slack");
    expect(open({ discord: "connected" })).toBe("discord");
    expect(open({ back: "hubspot" })).toBe("hubspot");
    expect(open({ error: "salesforce" })).toBe("salesforce");
  });
  it("shows the directory otherwise", () => {
    expect(open({})).toBeNull();
    expect(open({ open: "booking-calendly" })).toBeNull();
    expect(open({ error: "owner" })).toBeNull();
  });
});
