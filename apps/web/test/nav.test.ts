import { describe, expect, it } from "vitest";
import { activeNav, initials, NAV, pageTitle } from "@/components/app/nav";

describe("activeNav", () => {
  it("matches /app exactly and the other pages by prefix", () => {
    expect(activeNav("/app")?.title).toBe("Home");
    expect(activeNav("/app/calls")?.title).toBe("Calls");
    expect(activeNav("/app/calls/abc")?.title).toBe("Calls");
    expect(activeNav("/app/practice")?.title).toBe("Practice");
    expect(activeNav("/app/callsx")).toBeUndefined();
    expect(activeNav("/app/setup")).toBeUndefined();
  });

  it("keeps Settings out of the nav but still titles its page", () => {
    expect(NAV.some((n) => n.href === "/app/settings")).toBe(false);
    expect(activeNav("/app/settings")).toBeUndefined();
    expect(pageTitle("/app/settings")).toBe("Settings");
    expect(pageTitle("/app/calls/abc")).toBe("Calls");
    expect(pageTitle("/app/setup")).toBeUndefined();
  });

  it("lists every app page once", () => {
    expect(new Set(NAV.map((n) => n.href)).size).toBe(NAV.length);
  });
});

describe("initials", () => {
  it("takes two letters from a name or an email", () => {
    expect(initials("Avery Brooks")).toBe("AB");
    expect(initials("rep@sample.example")).toBe("RE");
    expect(initials("owner-123@sample.example")).toBe("OW");
    expect(initials("x")).toBe("X");
  });
});
