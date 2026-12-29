import type { Page } from "@playwright/test";

/** The tallest blank area in each part of the page `selector` finds, at least `across` of the part's width, with the part's heading. Words, pictures, lines, controls and the edges of a card are not blank; the inside of a card is. */
export const blanks = (page: Page, selector: string, across: number) =>
  page.evaluate(([selector, across]) => {
    const CELL = 8;
    return [...document.querySelectorAll<HTMLElement>(selector)].filter((e) => e.getClientRects().length).map((column) => {
      const box = column.getBoundingClientRect();
      const [cols, rows] = [Math.floor(box.width / CELL), Math.ceil(box.height / CELL)];
      const inked = Array.from({ length: cols }, () => new Uint8Array(rows));
      const ink = (r: DOMRect) => {
        for (let x = Math.max(0, Math.floor((r.left - box.left) / CELL)); x < Math.min(cols, Math.ceil((r.right - box.left) / CELL)); x++)
          for (let y = Math.max(0, Math.floor((r.top - box.top) / CELL)); y < Math.min(rows, Math.ceil((r.bottom - box.top) / CELL)); y++) inked[x]![y] = 1;
      };
      const walk = document.createTreeWalker(column, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (n instanceof Text) {
          if (!n.data.trim() || n.parentElement!.closest(".sr-only")) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) ink(r);
          continue;
        }
        const el = n as HTMLElement;
        const r = el.getBoundingClientRect();
        if (el.matches('svg, img, input, button, [role="img"], [aria-hidden="true"]')) ink(r);
        const style = getComputedStyle(el);
        // Where a card starts and ends shows as a line does.
        const edge = el !== column && !/, 0\)$|transparent/.test(style.backgroundColor);
        for (const [side, line] of [["Top", new DOMRect(r.x, r.y, r.width, 1)], ["Bottom", new DOMRect(r.x, r.bottom - 1, r.width, 1)], ["Left", new DOMRect(r.x, r.y, 1, r.height)], ["Right", new DOMRect(r.right - 1, r.y, 1, r.height)]] as const)
          if (edge || (parseFloat(style[`border${side}Width`]) > 0 && !/, 0\)$|transparent/.test(style[`border${side}Color`]))) ink(line);
      }
      // The longest run of rows with no ink in any column of a window that wide.
      const wide = Math.floor(cols * across);
      let tallest = 0;
      const runs = new Uint16Array(cols);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) runs[x] = inked[x]![y] ? 0 : runs[x]! + 1;
        for (let x = 0; x + wide <= cols; x++) tallest = Math.max(tallest, Math.min(...runs.subarray(x, x + wide)));
      }
      return { band: column.querySelector("h1, h2")?.textContent ?? "", height: tallest * CELL };
    });
  }, [selector, across] as const);
