import { describe, expect, it } from "vitest";
import { bookingSetup, bookingsArrive, hookForTool, openTool, signedInTools } from "@/lib/booking-setup";

describe("bookingSetup", () => {
  it("gives each tool one way to connect", () => {
    expect(bookingSetup("calendly", null)).toBe("webhook");
    expect(bookingSetup("other", null)).toBe("webhook");
    expect(bookingSetup("acuity", null)).toBe("sign-in");
    expect(bookingSetup("zoho", "calendly")).toBe("sign-in");
    expect(bookingSetup("hubspot", null)).toBe("crm");
  });
  it("keeps a tool already saved on the webhook there", () => {
    expect(bookingSetup("acuity", "acuity")).toBe("webhook");
  });
});

describe("openTool", () => {
  it("opens the tool a sign-in came back from", () => {
    expect(openTool("zoho_bookings", ["calendly"])).toBe("zoho");
  });
  it("opens the only tool in use, and the list when there are none or several", () => {
    expect(openTool("", ["fluentbooking"])).toBe("fluentbooking");
    expect(openTool("hubspot", [])).toBeNull();
    expect(openTool("", ["fluentbooking", "zoho"])).toBeNull();
  });
});

it("names the booking tools behind connected sign-ins", () => {
  expect(signedInTools(["zoho_bookings", "stripe"])).toEqual(["zoho"]);
});

it("counts bookings as arriving only once one was read", () => {
  expect(bookingsArrive([])).toBe(false);
  expect(bookingsArrive([{ status: "incomplete" }, { status: "ignored" }])).toBe(false);
  expect(bookingsArrive([{ status: "incomplete" }, { status: "booked" }])).toBe(true);
});

describe("hookForTool", () => {
  const saved = { tool: "calcom", mapping: { website: "answers.site" } };
  it("keeps the mapping and signing secret of the same tool", () => {
    expect(hookForTool("calcom", saved)).toEqual({ tool: "calcom", mapping: { website: "answers.site" } });
  });
  it("clears them for a different tool", () => {
    expect(hookForTool("tidycal", saved)).toEqual({ tool: "tidycal", mapping: {}, signingSecret: null });
    expect(hookForTool("tidycal", { tool: null, mapping: null })).toEqual({ tool: "tidycal", mapping: {}, signingSecret: null });
  });
});
