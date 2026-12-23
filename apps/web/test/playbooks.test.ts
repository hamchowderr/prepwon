import { PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { fillLastRow, improvesLine, kindsLine, libraryLeft, priceLabel, usualNumbers } from "@/lib/playbooks";

describe("playbooks page helpers", () => {
  it("shows a price or asks for one", () => {
    expect(priceLabel(1500)).toBe("$1,500");
    expect(priceLabel(0)).toBe("$0");
    expect(priceLabel(null)).toBe("Set A Price");
  });

  it("labels an industry's usual numbers", () => {
    expect(usualNumbers({ leads: 1080, conv: 0.228, tx: 1, sale: 16500, margin: 0.3 })).toEqual([
      { label: "Leads A Year", value: "1,080" },
      { label: "Close Rate", value: "23%" },
      { label: "Average Sale", value: "$16,500" },
    ]);
  });

  it("says what a service improves", () => {
    expect(improvesLine("conv")).toBe("Improves Conversion");
    expect(improvesLine("margin")).toBe("Keeps More Of Each Sale");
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
