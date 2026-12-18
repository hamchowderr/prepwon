import { describe, expect, it } from "vitest";
import { openTab } from "@/lib/settings-tabs";

describe("settings tabs", () => {
  it("opens the tab named in the address, else Account", () => {
    expect(openTab("team")).toBe("team");
    expect(openTab(["usage", "team"])).toBe("usage");
    expect(openTab("nope")).toBe("account");
    expect(openTab(undefined)).toBe("account");
  });
});
