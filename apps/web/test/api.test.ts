import { describe, expect, it, vi } from "vitest";
import { apiBase, forward, safeId } from "@/lib/server/api";

const env = { PREPWON_API_URL: "https://api.example/ " };

describe("the API server's address", () => {
  it("is read from PREPWON_API_URL without a trailing slash, or null", () => {
    expect(apiBase({ PREPWON_API_URL: "https://api.example//" })).toBe("https://api.example");
    expect(apiBase(env)).toBe("https://api.example");
    expect(apiBase({})).toBeNull();
    expect(apiBase({ PREPWON_API_URL: "  " })).toBeNull();
  });
});

describe("forwarding to the API server", () => {
  it("answers 503 when the API server is not set, without calling anything", async () => {
    const fetcher = vi.fn();
    const res = await forward("/orgs/o/calls/c/live", {}, {}, fetcher);
    expect(res.status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends only the cookie and the body's type, and passes the answer through with its type", async () => {
    const fetcher = vi.fn(async () => new Response('{"ok":true}', { status: 201, headers: { "content-type": "application/json", "set-cookie": "x=1", "x-other": "y" } }));
    const res = await forward("/orgs/o/calls/c/math", { method: "POST", cookie: "better-auth.session_token=abc", body: '{"show":true}' }, env, fetcher);
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/o/calls/c/math", expect.objectContaining({
      method: "POST",
      headers: { cookie: "better-auth.session_token=abc", "content-type": "application/json" },
      body: '{"show":true}',
    }));
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("x-other")).toBeNull();
    expect(await res.json()).toEqual({ ok: true });
  });

  it("sends a file up as a stream", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("{}"));
    const body = new Blob(["audio"]).stream();
    await forward("/orgs/o/bookings/b/audio", { method: "POST", body }, env, fetcher);
    expect(fetcher).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ body, duplex: "half", headers: { "content-type": "application/octet-stream" } }));
  });

  it("sends no cookie for the prospect's screen", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    await forward("/orgs/o/calls/c/screen?token=t", {}, env, fetcher);
    expect(fetcher).toHaveBeenCalledWith("https://api.example/orgs/o/calls/c/screen?token=t", expect.objectContaining({ headers: {} }));
  });

  it("streams server-sent events through as they arrive", async () => {
    let push!: (s: string) => void;
    const upstream = new ReadableStream<Uint8Array>({
      start(c) {
        push = (s) => c.enqueue(new TextEncoder().encode(s));
      },
    });
    const fetcher = vi.fn(async () => new Response(upstream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache" } }));
    const res = await forward("/orgs/o/calls/c/live/stream", { cookie: "c" }, env, fetcher);
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    expect(res.headers.get("cache-control")).toBe("no-cache");
    const reader = res.body!.getReader();
    push('data: {"step":1}\n\n');
    expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: {"step":1}\n\n');
    push('data: {"step":2}\n\n');
    expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: {"step":2}\n\n');
    await reader.cancel();
  });

  it("answers 502 when the API server is down", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await forward("/x", {}, env, vi.fn(async () => Promise.reject(new Error("ECONNREFUSED"))));
    expect(res.status).toBe(502);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe("ids in the path", () => {
  it("allow letters, digits, dash and underscore only", () => {
    expect(safeId("call_1-A")).toBe(true);
    for (const bad of ["", "../x", "a/b", "a?b", "a%2F", "x".repeat(129)]) expect(safeId(bad)).toBe(false);
  });
});
