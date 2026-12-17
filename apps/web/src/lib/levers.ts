import type { Lever } from "@prepwon/domain";

/** Lever names as the app shows them. */
export const LEVER_NAMES: Record<Lever, string> = {
  leads: "Leads",
  conv: "Conversion",
  tx: "Repeat Purchases",
  sale: "Average Sale",
  margin: "Margin",
};
