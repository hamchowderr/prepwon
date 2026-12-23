import { PLAYBOOK_TEMPLATES, SERVICE_TEMPLATES } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { kindsLine, libraryLeft, numbersLine, priceLabel } from "@/lib/playbooks";

describe("playbooks page helpers", () => {
  it("shows a price or asks for one", () => {
    expect(priceLabel({ price: 1500, monthly: null })).toBe("$1,500");
    expect(priceLabel({ price: 0, monthly: null })).toBe("$0");
    expect(priceLabel({ price: 1500, monthly: 497 })).toBe("$1,500 + $497/mo");
    expect(priceLabel({ price: null, monthly: 497 })).toBe("$497/mo");
    expect(priceLabel({ price: null, monthly: null })).toBe("Set A Price");
  });

  it("puts an industry's usual numbers on one line", () => {
    expect(numbersLine({ leads: 1080, conv: 0.228, tx: 1, sale: 16500, margin: 0.3 })).toBe("1,080 Leads · 23% Close · $16,500 Sale");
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
