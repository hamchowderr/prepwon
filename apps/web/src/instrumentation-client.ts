import { reloadWhenStale } from "@/lib/stale-page";

// Runs before the page's own code, so every button's request passes through it.
window.fetch = reloadWhenStale(window.fetch.bind(window), { reload: () => window.location.reload(), store: window.sessionStorage, now: Date.now });
