import { expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    panelRecord?: string[];
  }
}

/** Notes every key press, and each panel's arrival, state, animations and removal. Call before the first page opens. */
export async function recordPanels(page: Page) {
  await page.addInitScript(() => {
    const record: string[] = [];
    window.panelRecord = record;
    const note = (text: string) => record.push(`${performance.now().toFixed(0)} ms ${text}`);
    const name = (el: unknown) => (el instanceof Element ? (el.getAttribute("data-slot") ?? el.tagName.toLowerCase()) : String(el));
    document.addEventListener(
      "keydown",
      (e) => {
        note(`key ${e.key}, focus on ${name(document.activeElement)}`);
        setTimeout(() => note(`key ${e.key} ${e.defaultPrevented ? "was taken by a panel" : "was not taken"}`));
      },
      { capture: true },
    );
    for (const type of ["animationstart", "animationend", "animationcancel"] as const) {
      document.addEventListener(type, (e) => /^(sheet|popover)-/.test(name(e.target)) && note(`${type} ${e.animationName} on ${name(e.target)}`), { capture: true });
    }
    const panelIn = (node: Node) => (node instanceof Element ? (node.matches("[role=dialog]") ? node : node.querySelector("[role=dialog]")) : null);
    new MutationObserver((changes) => {
      for (const c of changes) {
        if (c.type === "attributes") {
          if (c.target instanceof Element && c.target.matches("[role=dialog]")) note(`${name(c.target)} is ${c.target.getAttribute("data-state")}`);
          continue;
        }
        for (const [nodes, what] of [[c.addedNodes, "added"], [c.removedNodes, "removed"]] as const) {
          for (const node of nodes) {
            const panel = panelIn(node);
            if (panel) note(`${name(panel)} ${what}`);
          }
        }
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
  });
}

/** One Escape has closed every panel. When it has not, the failure carries what `recordPanels` saw. */
export async function expectPanelsClosed(page: Page, message: string) {
  try {
    await expect(page.getByRole("dialog"), message).toHaveCount(0);
  } catch (error) {
    const seen = await page.evaluate(() => {
      const open = [...document.querySelectorAll("[role=dialog]")].map((d) => {
        const animations = d.getAnimations().map((a) => `${a instanceof CSSAnimation ? a.animationName : "transition"} ${a.playState} at ${a.currentTime}`);
        return `${d.getAttribute("data-slot")} is ${d.getAttribute("data-state")}, animations: ${animations.join("; ") || "none"}`;
      });
      return [...(window.panelRecord ?? []), `now ${performance.now().toFixed(0)} ms, page ${document.visibilityState}, focused ${document.hasFocus()}`, ...open].join("\n");
    });
    throw new Error(`${error instanceof Error ? error.message : String(error)}\n\nWhat the page did:\n${seen}`);
  }
}
