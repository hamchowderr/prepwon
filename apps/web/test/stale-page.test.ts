import { describe, expect, it, vi } from "vitest";
import { justReloaded, reloadWhenStale } from "@/lib/stale-page";

function page(stored: string | null = null) {
  let value = stored;
  const store = { getItem: () => value, setItem: (_: string, v: string) => void (value = v) } as unknown as Storage;
  return { reload: vi.fn(), store, now: () => 100_000 };
}
const answer = (headers: Record<string, string> = {}) => vi.fn(async () => new Response("ok", { headers }));
const gone = () => answer({ "x-nextjs-action-not-found": "1" });

describe("reloadWhenStale", () => {
  it("passes every other answer through", async () => {
    const p = page();
    expect(await (await reloadWhenStale(answer(), p)("/app")).text()).toBe("ok");
    expect(p.reload).not.toHaveBeenCalled();
  });

  it("reloads once when the page's version is gone, and never answers the button", async () => {
    const p = page();
    const answered = vi.fn();
    void reloadWhenStale(gone(), p)("/app").then(answered);
    await vi.waitFor(() => expect(p.reload).toHaveBeenCalledTimes(1));
    expect(answered).not.toHaveBeenCalled();
    expect(justReloaded(p.store, 101_000)).toBe(true);
    expect(justReloaded(p.store, 200_000)).toBe(false);
  });

  it("does not reload again right after a reload that did not help", async () => {
    const p = page("95000");
    expect((await reloadWhenStale(gone(), p)("/app")).ok).toBe(true);
    expect(p.reload).not.toHaveBeenCalled();
  });

  it("lets the error show when the browser keeps nothing", async () => {
    const p = page();
    p.store.getItem = () => {
      throw new Error("blocked");
    };
    expect((await reloadWhenStale(gone(), p)("/app")).ok).toBe(true);
    expect(justReloaded(p.store, 0)).toBe(false);
  });
});
