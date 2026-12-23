import { PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { CATEGORY_COLORS, CATEGORY_ORDER, categoryOf } from "@/lib/levers";
import { byCategory, fillLastRow, kindsLine, libraryLeft, priceLabel, usualNumbers } from "@/lib/playbooks";

describe("playbooks page helpers", () => {
  it("shows a price or asks for one", () => {
    expect(priceLabel({ price: 1500, monthly: null })).toBe("$1,500");
    expect(priceLabel({ price: 0, monthly: null })).toBe("$0");
    expect(priceLabel({ price: 1500, monthly: 497 })).toBe("$1,500 + $497/mo");
    expect(priceLabel({ price: null, monthly: 497 })).toBe("$497/mo");
    expect(priceLabel({ price: null, monthly: null })).toBe("Set A Price");
  });

  it("labels an industry's usual numbers", () => {
    expect(usualNumbers({ leads: 1080, conv: 0.228, tx: 1, sale: 16500, margin: 0.3 })).toEqual([
      { category: "leads", label: "Leads A Year", value: "1,080" },
      { category: "conv", label: "Close Rate", value: "23%" },
      { category: "sale", label: "Average Sale", value: "$16,500" },
    ]);
  });

  it("keeps services in the same category together", () => {
    expect(byCategory(SERVICE_TEMPLATES).map((t) => t.lever)).toEqual(
      ["leads", "leads", "leads", "conv", "conv", "conv", "tx", "tx", "sale", "margin", "margin", "margin"],
    );
  });

  it("gives every category its own colour, and customer numbers the repeat one", () => {
    expect(new Set(CATEGORY_ORDER.map((c) => CATEGORY_COLORS[c].tag)).size).toBe(5);
    expect(new Set(CATEGORY_ORDER)).toEqual(new Set(Object.keys(CATEGORY_COLORS)));
    expect([categoryOf("existing"), categoryOf("stay"), categoryOf("conv")]).toEqual(["tx", "tx", "conv"]);
  });

  it("fills the last row of the industries grid", () => {
    expect(fillLastRow(0, 21)).toBe("");
    expect(fillLastRow(20, 21)).toBe("col-span-2 sm:col-span-4");
    expect(fillLastRow(21, 22)).toBe("sm:col-span-3");
    expect(fillLastRow(22, 23)).toBe("col-span-2 sm:col-span-2");
    expect(fillLastRow(19, 20)).toBe("sm:col-span-1");
  });

  it("lists the kinds of business an industry covers", () => {
    expect(kindsLine([{ name: "Home Cleaning" }, { name: "Commercial Cleaning" }])).toBe("Covers Home Cleaning, Commercial Cleaning");
  });

  it("leaves out what the org already added, own items included", () => {
    const left = libraryLeft(
      [{ templateId: "speed-to-lead" }, { templateId: null }],
      [{ templateId: "roofing" }],
    );
    expect(left.services).toHaveLength(SERVICE_TEMPLATES.length - 1);
    expect(left.services.some((t) => t.id === "speed-to-lead")).toBe(false);
    expect(left.playbooks).toHaveLength(PLAYBOOK_TEMPLATES.length - 1);
    expect(left.playbooks[0]!.id).toBe(PLAYBOOK_TEMPLATES.find((t) => t.id !== "roofing")!.id);
  });
});
