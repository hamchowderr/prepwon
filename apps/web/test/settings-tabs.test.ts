import { describe, expect, it } from "vitest";
import { openTab } from "@/lib/settings-tabs";

describe("settings tabs", () => {
  it("opens the tab named in the address, else Account", () => {
    expect(openTab("team")).toBe("team");
    expect(openTab(["appearance", "team"])).toBe("appearance");
    expect(openTab("usage")).toBe("account");
    expect(openTab("nope")).toBe("account");
    expect(openTab(undefined)).toBe("account");
  });
});
