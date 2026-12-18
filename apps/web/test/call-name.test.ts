import { describe, expect, it } from "vitest";
import { type CallRowData, callMatches, callName } from "@/lib/call-name";

const base = { prospectName: "", email: "", website: "" };

describe("call names", () => {
  it("prefers the company the report found", () => {
    expect(callName({ ...base, company: "Ridge Roofing Co", prospectName: "Dana Ortiz", email: "dana@ridge.example" })).toBe("Ridge Roofing Co");
  });

  it("uses the guest's own name", () => {
    expect(callName({ ...base, prospectName: "Dana Ortiz", email: "dana@ridge.example" })).toBe("Dana Ortiz");
  });

  it("never shows the half of an email as a name: the website, then the whole email", () => {
    expect(callName({ prospectName: "john.smith", email: "john.smith@acme.example", website: "https://www.acme.example" })).toBe("acme.example");
    expect(callName({ prospectName: "John.Smith", email: "john.smith@gmail.com", website: "" })).toBe("john.smith@gmail.com");
    expect(callName({ ...base, prospectName: "pat@x.example", email: "pat@x.example" })).toBe("pat@x.example");
  });

  it("falls back to a label when nothing is known", () => {
    expect(callName(base)).toBe("Unnamed Prospect");
  });
});

describe("call filters", () => {
  const row: CallRowData = { bookingId: "b", name: "Ridge Roofing", email: "dana@ridge.example", startsAt: null, platform: null, group: "upcoming", mine: false };

  it("keeps a row only in its own group", () => {
    expect(callMatches(row, "upcoming", "team", "")).toBe(true);
    expect(callMatches(row, "past", "team", "")).toBe(false);
    expect(callMatches({ ...row, group: "cancelled" }, "upcoming", "team", "")).toBe(false);
  });

  it("shows only the rep's own calls under Mine", () => {
    expect(callMatches(row, "upcoming", "mine", "")).toBe(false);
    expect(callMatches({ ...row, mine: true }, "upcoming", "mine", "")).toBe(true);
  });

  it("searches name and email", () => {
    expect(callMatches(row, "upcoming", "team", "RIDGE")).toBe(true);
    expect(callMatches(row, "upcoming", "team", "dana@")).toBe(true);
    expect(callMatches(row, "upcoming", "team", "acme")).toBe(false);
  });
});
