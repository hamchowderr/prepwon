import { describe, expect, it } from "vitest";
import { creditFriend, friendsJoined, loadShare } from "../src/lib/share";

const answering = (status: number, body: unknown) => (async () => Response.json(body, { status })) as typeof fetch;
const offline = (async () => Promise.reject(new Error("offline"))) as typeof fetch;

describe("share link", () => {
  it("says how many friends joined", () => {
    expect(friendsJoined(0)).toBe("Nobody has joined with your link yet.");
    expect(friendsJoined(1)).toBe("1 friend has joined with your link.");
    expect(friendsJoined(3)).toBe("3 friends have joined with your link.");
  });

  it("reads the link, and gives null when it can't", async () => {
    const link = { shareUrl: "https://prepwon.com/start?ref=abcdefgh", friends: 2, waitlist: true };
    expect(await loadShare(answering(200, link))).toEqual(link);
    expect(await loadShare(answering(401, { error: "Sign in again." }))).toBeNull();
    expect(await loadShare(answering(200, {}))).toBeNull();
    expect(await loadShare(offline)).toBeNull();
  });

  it("sends a friend's code, nothing without one, and never throws", async () => {
    const sent: unknown[] = [];
    const record = (async (url: string, init: RequestInit) => {
      sent.push([url, init.method, init.body]);
      return Response.json({ credited: true });
    }) as unknown as typeof fetch;
    await creditFriend("abcdefgh", record);
    await creditFriend("", record);
    expect(sent).toEqual([["/api/share", "POST", JSON.stringify({ ref: "abcdefgh" })]]);
    await expect(creditFriend("abcdefgh", offline)).resolves.toBeUndefined();
  });
});
