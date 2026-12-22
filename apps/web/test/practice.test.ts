import { describe, expect, it, vi } from "vitest";
import { clock } from "@/lib/practice";
import { practiceState } from "@/lib/server/practice";

const env = { PREPWON_API_URL: "https://api.test" };

describe("practice calls in the web app", () => {
  it("asks the server whether a call can start", async () => {
    const answers = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));
    const ready = answers(200, { ready: true });
    expect(await practiceState("org_1", "bk1", "c=1", env, ready)).toBe("ready");
    expect(String(ready.mock.calls[0]![0])).toBe("https://api.test/orgs/org_1/bookings/bk1/practice");
    expect(await practiceState("org_1", "bk1", null, env, answers(200, { ready: false }))).toBe("waiting");
    expect(await practiceState("org_1", "bk1", null, env, answers(503, {}))).toBe("off");
    expect(await practiceState("org_1", "bk1", null, {})).toBe("off");
  });

  it("shows seconds as a call timer", () => {
    expect([0, 9, 75, 900].map(clock)).toEqual(["0:00", "0:09", "1:15", "15:00"]);
  });
});
