import { describe, expect, it } from "vitest";
import { callName, homeOverview } from "@/lib/home";
import type { BookedCall } from "@/lib/server/calls";
import type { Deal } from "@/lib/server/deals";

const NOW = new Date("2026-12-18T12:00:00Z");
const h = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();

function call(id: string, startsAt: string | null, over: Partial<BookedCall> = {}): BookedCall {
  return {
    bookingId: id,
    prospect: { name: `Guest ${id}`, email: `${id}@acme.example`, website: "" },
    meetingUrl: null,
    startsAt,
    cancelledAt: null,
    over: false,
    report: { status: "ready", content: null },
    bot: null,
    recordBy: null,
    ...over,
  };
}

function deal(bookingId: string, stage: Deal["stage"], updatedAt: string, value: number | null = null, monthly: number | null = null): Deal {
  return { bookingId, stage, reason: null, nextStep: null, nextAt: null, value, monthly, company: "", prospect: "", playbook: null, updatedAt, startsAt: null };
}

describe("Home's week", () => {
  it("counts the week's calls and their reports, and leaves out cancelled and later calls", () => {
    const upcoming = [
      call("a", h(2)),
      call("b", h(30), { report: { status: "researching", content: null } }),
      call("c", h(50), { report: null }),
      call("x", h(60), { cancelledAt: h(-1) }),
      call("later", h(24 * 9)),
    ];
    const o = homeOverview(upcoming, [], [], NOW, 3);
    expect(o.week).toBe(3);
    expect(o.reports).toEqual({ ready: 1, running: 2 });
    expect(o.upcoming.map((c) => c.bookingId)).toEqual(["a", "b", "c"]);
  });

  it("lists past calls of the last 30 days with no outcome, and this month's wins", () => {
    const past = [call("p1", h(-5)), call("p2", h(-48)), call("old", h(-24 * 40)), call("gone", h(-3), { cancelledAt: h(-4) })];
    const deals = [
      deal("p2", "won", "2026-12-10T10:00:00Z", 4000),
      deal("z", "won", "2026-12-02T10:00:00Z", 1500, 497),
      deal("y", "won", "2026-11-28T10:00:00Z", 9000),
      deal("w", "open", "2026-12-12T10:00:00Z"),
    ];
    const o = homeOverview([], past, deals, NOW);
    expect(o.toLog.map((c) => c.bookingId)).toEqual(["p1"]);
    expect(o.won).toEqual({ count: 2, value: 5500, monthly: 497 });
    expect(o.open).toBe(1);
  });

  it("names a call by its researched company, else its guest", () => {
    const content = { company: { name: "Ridge Roofing Co" } } as unknown as NonNullable<BookedCall["report"]>["content"];
    expect(callName(call("a", null, { report: { status: "ready", content } }))).toBe("Ridge Roofing Co");
    expect(callName(call("a", null))).toBe("Guest a");
  });
});
