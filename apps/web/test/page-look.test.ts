import { readFileSync } from "node:fs";
import { DEFAULT_LOOK } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { lightLogo, lookStyle } from "@/lib/page-look";
import { loadLook, readSiteLook, saveLook } from "@/lib/server/look";

const env = { PREPWON_API_URL: "http://api.test" };

describe("the prospect page's look", () => {
  it("has the same defaults in the stylesheet as in the colour rules", () => {
    const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
    const block = css.slice(css.indexOf("\n.plan-page {"));
    for (const [name, value] of Object.entries(lookStyle(DEFAULT_LOOK)!)) expect(block, name).toContain(`${name}: ${value};`);
  });

  it("leaves the stylesheet alone when nothing is set", () => {
    expect(lookStyle(null)).toBeUndefined();
  });

  it("puts a dark plate behind a light see-through logo only", () => {
    const pixels = (...p: number[][]) => new Uint8ClampedArray(p.flat());
    const [clear, white, navy] = [[0, 0, 0, 0], [255, 255, 255, 255], [10, 20, 80, 255]];
    expect(lightLogo(pixels(clear, white))).toBe(true);
    expect(lightLogo(pixels(clear, navy))).toBe(false);
    expect(lightLogo(pixels(white, white))).toBe(false);
    expect(lightLogo(pixels(clear, clear))).toBe(false);
  });
});

describe("the look on the API server", () => {
  const answering = (status: number, body: unknown, seen: unknown[] = []) =>
    (async (url: string, init: RequestInit) => (seen.push([init.method, url, init.body]), Response.json(body, { status }))) as unknown as typeof fetch;

  it("loads it, and says it cannot when the server does not answer", async () => {
    expect(await loadLook("o1", "c", env, answering(200, { look: null }))).toEqual({ look: null });
    expect(await loadLook("o1", "c", env, answering(500, {}))).toBeNull();
    expect(await loadLook("o1", "c", {})).toBeNull();
  });

  it("saves it, and passes on why not without the field's name", async () => {
    const seen: unknown[] = [];
    expect(await saveLook("o1", "c", DEFAULT_LOOK, env, answering(200, { look: DEFAULT_LOOK }, seen))).toEqual({ ok: true, value: { look: DEFAULT_LOOK } });
    expect(seen).toEqual([["PUT", "http://api.test/orgs/o1/company/look", JSON.stringify(DEFAULT_LOOK)]]);
    expect(await saveLook("o1", "c", DEFAULT_LOOK, env, answering(400, { message: "logo.src: This logo is too large" }))).toEqual({ ok: false, error: "This logo is too large" });
  });

  it("reads the website", async () => {
    const seen: unknown[] = [];
    const found = { logo: null, brand: "#123456", hot: null };
    expect(await readSiteLook("o1", "c", env, answering(200, found, seen))).toEqual({ ok: true, value: found });
    expect(seen[0]).toEqual(["POST", "http://api.test/orgs/o1/company/look/read", undefined]);
    expect(await readSiteLook("o1", "c", env, answering(502, { message: "Your website could not be read." }))).toEqual({ ok: false, error: "Your website could not be read." });
  });
});
