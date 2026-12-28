import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { pagePolicy } from "../src/lib/script-policy";
import { config, proxy } from "../src/proxy";

const open = (path: string, headers: Record<string, string> = {}) => proxy(new NextRequest(`https://app.example${path}`, { headers }));
const codeOf = (policy: string | null) => policy?.match(/'nonce-([\w+/=]+)'/)?.[1];

describe("the script policy", () => {
  it("sends a new code with every page, the same one to the browser and to Next", () => {
    const [one, two] = [open("/sign-in"), open("/f/org/bk1")];
    const code = codeOf(one.headers.get("content-security-policy"));
    expect(code).toBeTruthy();
    expect(codeOf(two.headers.get("content-security-policy"))).not.toBe(code);
    expect(one.headers.get("x-middleware-request-content-security-policy")).toBe(one.headers.get("content-security-policy"));
    expect(one.headers.get("x-middleware-request-x-nonce")).toBe(code);
  });

  it("ignores a code the visitor sends", () => {
    const res = open("/sign-in", { "x-nonce": "mine", "content-security-policy": "script-src 'nonce-mine'" });
    expect(res.headers.get("x-middleware-request-x-nonce")).not.toBe("mine");
    expect(res.headers.get("x-middleware-request-content-security-policy")).not.toContain("mine");
  });

  it("allows eval only while developing, and keeps the rules every answer has", () => {
    expect(pagePolicy("a", false)).toBe("frame-ancestors 'self'; base-uri 'self'; object-src 'none'; script-src 'nonce-a' 'strict-dynamic'");
    expect(pagePolicy("a", true)).toContain("'unsafe-eval'");
  });

  it("sends a signed-out visitor from /app to sign in, and from nowhere else", () => {
    expect(open("/app").headers.get("location")).toBe("https://app.example/sign-in");
    // The page they asked for goes along, so sign-in can open it.
    expect(open("/app/report/bk1").headers.get("location")).toBe("https://app.example/sign-in?next=%2Fapp%2Freport%2Fbk1");
    for (const path of ["/application", "/sign-in", "/a/org/bk1", "/screen/org/c1"]) expect(open(path).headers.get("location")).toBeNull();
    expect(open("/app", { cookie: "better-auth.session_token=x" }).headers.get("location")).toBeNull();
  });

  it("covers every page, not the API or Next's own files", () => {
    const covers = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);
    for (const path of ["/app", "/sign-in", "/a/org/bk1", "/f/org/bk1", "/screen/org/c1", "/nowhere"]) expect(covers(path), path).toBe(true);
    for (const path of ["/api/share", "/_next/static/chunks/a.js"]) expect(covers(path), path).toBe(false);
  });
});
