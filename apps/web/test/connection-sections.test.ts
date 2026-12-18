import { describe, expect, it } from "vitest";
import { connectedLabel, openSection, providerSection } from "@/lib/connection-sections";

describe("openSection", () => {
  it("opens the section named in the address", () => {
    expect(openSection({ section: "payments" })).toBe("payments");
    expect(openSection({ section: "meetings", back: "hubspot" })).toBe("meetings");
  });
  it("ignores an unknown section name", () => {
    expect(openSection({ section: "billing" })).toBe("booking");
  });
  it("returns to the section a sign-in or a change came back from", () => {
    expect(openSection({ back: "hubspot" })).toBe("crm");
    expect(openSection({ error: "stripe" })).toBe("payments");
    expect(openSection({ back: "acuity_scheduling" })).toBe("booking");
    expect(openSection({ slack: "connected" })).toBe("notices");
    expect(openSection({ chat: "removed" })).toBe("notices");
    expect(openSection({ calendar: "failed" })).toBe("calendar");
  });
  it("opens on Booking Tools by default", () => {
    expect(openSection({})).toBe("booking");
    expect(openSection({ error: "owner" })).toBe("booking");
  });
});

describe("providerSection", () => {
  it("lists each tool in its own section", () => {
    expect(providerSection("salesforce")).toBe("crm");
    expect(providerSection("zoho_bookings")).toBe("booking");
    expect(providerSection("stripe")).toBe("payments");
  });
});

describe("connectedLabel", () => {
  it("counts what is connected, in Title Case", () => {
    expect(connectedLabel(0)).toBe("Not Connected");
    expect(connectedLabel(1)).toBe("1 Connected");
    expect(connectedLabel(3)).toBe("3 Connected");
  });
});
