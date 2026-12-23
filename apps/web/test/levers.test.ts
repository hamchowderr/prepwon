import { INDUSTRY_TALK } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { capacityName } from "@/lib/levers";

describe("capacityName", () => {
  it("names each number in the industry's own unit", () => {
    const { unit } = INDUSTRY_TALK.roofing!;
    expect([capacityName("room", unit), capacityName("empty", unit), capacityName("worth", unit)]).toEqual(["Roofs A Week When Full", "Roofs A Week Still Open", "One Roof Brings In"]);
  });
  it("leaves the week out for what is held until it ends", () => {
    expect(capacityName("room", INDUSTRY_TALK.property!.unit)).toBe("Doors When Full");
    expect(capacityName("room", INDUSTRY_TALK.restaurant!.units!.hotel!)).toBe("Room Nights A Week When Full");
  });
});
