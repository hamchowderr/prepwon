/**
 * A page left open while a new version goes live has buttons the server no
 * longer knows. Next.js marks its answer to one with this header.
 */
const NOT_FOUND = "x-nextjs-action-not-found";
const KEY = "pw_reloaded_at";
const ONCE_MS = 10_000;

/** `fetch` that reloads the page when its version is gone, instead of letting the button fail. */
export function reloadWhenStale(fetchImpl: typeof fetch, page: { reload: () => void; store: Storage; now: () => number }): typeof fetch {
  return async (input, init) => {
    const res = await fetchImpl(input, init);
    if (res.headers.get(NOT_FOUND) !== "1") return res;
    try {
      // A second time this soon, reloading did not help: let the error show.
      if (page.now() - Number(page.store.getItem(KEY) ?? 0) < ONCE_MS) return res;
      page.store.setItem(KEY, String(page.now()));
    } catch {
      return res;
    }
    page.reload();
    // The button stays busy until the new page is there.
    return new Promise<Response>(() => {});
  };
}

/** Whether this page was just reloaded for that reason. */
export function justReloaded(store: Storage, now: number): boolean {
  try {
    return now - Number(store.getItem(KEY) ?? 0) < ONCE_MS;
  } catch {
    return false;
  }
}
