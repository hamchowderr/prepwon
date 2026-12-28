import { describe, expect, it, vi } from "vitest";
import { finishChatConnect, isChatPlatform, loadChatChannels, removeChatChannel, startChatConnect } from "@/lib/server/notice-channels";

const env = { PREPWON_API_URL: "https://api.example" };

describe("a rep's chat apps for notices", () => {
  it("reads them from the API server with the rep's cookie", async () => {
    const view = { platforms: ["telegram"], channels: [{ platform: "telegram", label: "Sam", createdAt: "2026-12-17T10:00:00Z" }] };
    const fetcher = vi.fn(async () => Response.json(view));
    expect(await loadChatChannels("org_1", "c=1", env, fetcher)).toEqual({ view });
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/org_1/notice-channels", expect.objectContaining({ method: "GET", headers: { cookie: "c=1" } }));
  });

  it("is null without an API server or when it runs no chat app, and a plain error when it fails", async () => {
    expect(await loadChatChannels("org_1", null, {}, vi.fn())).toBeNull();
    expect(await loadChatChannels("org_1", null, env, vi.fn(async () => Response.json({}, { status: 503 })))).toBeNull();
    expect(await loadChatChannels("org_1", null, env, vi.fn(async () => new Response("x", { status: 500 })))).toEqual({
      error: "Your chat apps could not be read. Try again in a moment.",
    });
  });

  it("starts a link and passes only Slack, Discord, Telegram and Teams addresses on", async () => {
    const step = { kind: "code", code: "ABCD2345", url: "https://t.me/prepwon_bot?start=ABCD2345" };
    const fetcher = vi.fn(async () => Response.json(step));
    expect(await startChatConnect("org_1", "telegram", "c=1", env, fetcher)).toEqual(step);
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/org_1/notice-channels/telegram/connect", expect.objectContaining({ method: "POST" }));
    const slack = { kind: "redirect", url: "https://slack.com/oauth/v2/authorize?state=x" };
    expect(await startChatConnect("org_1", "slack", null, env, vi.fn(async () => Response.json(slack)))).toEqual(slack);
    const discord = { kind: "redirect", url: "https://discord.com/oauth2/authorize?state=x" };
    expect(await startChatConnect("org_1", "discord", null, env, vi.fn(async () => Response.json(discord)))).toEqual(discord);
    const elsewhere = vi.fn(async () => Response.json({ kind: "redirect", url: "https://evil.example/" }));
    expect(await startChatConnect("org_1", "slack", null, env, elsewhere)).toHaveProperty("error");
    const badCode = vi.fn(async () => Response.json({ kind: "code", code: "<b>", url: "https://t.me/x" }));
    expect(await startChatConnect("org_1", "telegram", null, env, badCode)).toHaveProperty("error");
    expect(await startChatConnect("org_1", "teams", null, env, vi.fn(async () => Response.json({}, { status: 503 })))).toHaveProperty("error");
  });

  it("finishes a sign-in with the signed-in person's session, and goes only to Discord for a second step", async () => {
    const query = new URLSearchParams({ state: "s", code: "k" });
    const fetcher = vi.fn(async () => Response.json({ result: "connected" }));
    expect(await finishChatConnect("slack", query, "c=1", env, fetcher)).toEqual({ result: "connected" });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.example/notices/slack/finish",
      expect.objectContaining({ method: "POST", headers: expect.objectContaining({ cookie: "c=1" }), body: JSON.stringify({ state: "s", code: "k" }) }),
    );
    const second = vi.fn(async () => Response.json({ next: "https://discord.com/oauth2/authorize?state=x" }));
    expect(await finishChatConnect("discord", new URLSearchParams({ state: "s", code: "k", added: "1" }), null, env, second)).toEqual({ next: "https://discord.com/oauth2/authorize?state=x" });
    expect(second).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ body: JSON.stringify({ state: "s", code: "k", addedToServer: true }) }));
    for (const answer of [{ next: "https://evil.example/" }, { result: "<b>&x=1" }, {}]) {
      expect(await finishChatConnect("discord", query, null, env, vi.fn(async () => Response.json(answer)))).toEqual({ result: "failed" });
    }
    expect(await finishChatConnect("slack", query, null, env, vi.fn(async () => new Response(null, { status: 401 })))).toEqual({ result: "failed" });
    const unused = vi.fn();
    expect(await finishChatConnect("slack", new URLSearchParams({ state: "s" }), "c=1", env, unused)).toEqual({ result: "failed" });
    expect(unused).not.toHaveBeenCalled();
  });

  it("disconnects, and treats one already gone as done", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 204 }));
    expect(await removeChatChannel("org_1", "teams", "c=1", env, fetcher)).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/org_1/notice-channels/teams", expect.objectContaining({ method: "DELETE" }));
    expect(await removeChatChannel("org_1", "teams", null, env, vi.fn(async () => Response.json({}, { status: 404 })))).toEqual({ ok: true });
    expect(await removeChatChannel("org_1", "teams", null, env, vi.fn(async () => new Response("x", { status: 500 })))).toHaveProperty("error");
  });

  it("knows the three platforms", () => {
    expect(["slack", "teams", "telegram", "discord", "email"].map(isChatPlatform)).toEqual([true, true, true, true, false]);
  });
});
