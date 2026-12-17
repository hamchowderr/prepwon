import { describe, expect, it } from "vitest";
import { ACCENTS, appearanceAttributes, DEFAULT_APPEARANCE, parseAppearance, SIZES } from "@/lib/appearance";

describe("parseAppearance", () => {
  it("reads a stored appearance", () => {
    expect(parseAppearance('{"theme":"paper","accent":"green","size":"lg"}')).toEqual({
      theme: "paper",
      accent: "green",
      size: "lg",
    });
  });

  it("falls back to the default for missing, unknown or broken values", () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("not json")).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("[1]")).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance('{"theme":"neon","accent":"pink","size":"huge"}')).toEqual(DEFAULT_APPEARANCE);
  });
});

describe("appearanceAttributes", () => {
  it("always sets the theme and leaves default accent and size off", () => {
    expect(appearanceAttributes(DEFAULT_APPEARANCE)).toEqual({
      "data-pw-theme": "night",
      "data-pw-accent": null,
      "data-pw-size": null,
    });
    expect(appearanceAttributes({ theme: "paper", accent: "rust", size: "xs" })).toEqual({
      "data-pw-theme": "paper",
      "data-pw-accent": "rust",
      "data-pw-size": "xs",
    });
  });
});

describe("the pre-paint script", () => {
  it("applies the same attributes as appearanceAttributes", async () => {
    const { APPEARANCE_SCRIPT, STORAGE_KEY } = await import("@/lib/appearance");
    for (const accent of ACCENTS.map((a) => a.id)) {
      for (const size of SIZES.map((s) => s.id)) {
        const stored = { theme: "paper", accent, size };
        const attrs: Record<string, string> = {};
        const storage = { getItem: (key: string) => (key === STORAGE_KEY ? JSON.stringify(stored) : null) };
        const documentElement = { setAttribute: (k: string, v: string) => (attrs[k] = v) };
        new Function("localStorage", "document", APPEARANCE_SCRIPT)(storage, { documentElement });
        const expected = Object.fromEntries(
          Object.entries(appearanceAttributes(parseAppearance(JSON.stringify(stored)))).filter(([, v]) => v !== null),
        );
        expect(attrs).toEqual(expected);
      }
    }
  });
});
