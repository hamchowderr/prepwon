import { BASE_INFO, type CapacityKey, type CapacityUnit, LEVER_INFO, type Lever, type NumberKey } from "@prepwon/domain";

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

const title = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** A capacity number's name in the industry's own unit: "Roofs A Week When Full". */
export function capacityName(key: CapacityKey, unit: CapacityUnit): string {
  const many = title(unit.many);
  const when = unit.per === "week" ? " A Week" : "";
  return { room: `${many}${when} When Full`, empty: `${many}${when} Still Open`, worth: `One ${title(unit.one)} Brings In` }[key];
}
