import { BASE_INFO, LEVER_INFO, type Lever, type NumberKey } from "@prepwon/domain";

/** Lever names as the app shows them. */
export const LEVER_NAMES: Record<Lever, string> = {
  leads: "Leads",
  conv: "Conversion",
  tx: "Repeat Purchases",
  sale: "Average Sale",
  margin: LEVER_INFO.margin.name,
};

/** Every number an owner may say, as the app shows it. */
export const NUMBER_NAMES: Record<NumberKey, string> = {
  ...LEVER_NAMES,
  existing: BASE_INFO.existing.name,
  stay: BASE_INFO.stay.name,
};
