import { describe, expect, it } from "vitest";
import { joinLimit } from "../src/lib/server/join-limit";

const from = (address?: string) => new Request("http://app.test/api/waitlist", { method: "POST", headers: address ? { "x-forwarded-for": address } : {} });

describe("waitlist limit", () => {
  it("stops one address at the limit and leaves others alone", async () => {
    const limit = joinLimit(2);
    expect(await limit.allows(from("203.0.113.1"))).toBe(true);
    expect(await limit.allows(from("203.0.113.1"))).toBe(true);
    expect(await limit.allows(from("203.0.113.1"))).toBe(false);
    expect(await limit.allows(from("203.0.113.2"))).toBe(true);
  });

  it("goes by the address the proxy saw, not one the caller made up", async () => {
    const limit = joinLimit(1);
    expect(await limit.allows(from("198.51.100.1, 203.0.113.1"))).toBe(true);
    expect(await limit.allows(from("198.51.100.2, 203.0.113.1"))).toBe(false);
  });

  it("counts requests without an address together", async () => {
    const limit = joinLimit(1);
    expect(await limit.allows(from())).toBe(true);
    expect(await limit.allows(from())).toBe(false);
  });
});
