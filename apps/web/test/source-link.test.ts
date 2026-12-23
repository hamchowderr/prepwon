import { describe, expect, it } from "vitest";
import { hostOf, sourceHref, websiteHref } from "@/lib/source-link";

const page = "https://ridge.example/contact";

describe("sourceHref", () => {
  it("opens the page at the quoted words", () => {
    expect(sourceHref(page, "Leave a message, we call-back")).toBe(`${page}#:~:text=Leave%20a%20message%2C%20we%20call%2Dback`);
  });

  it("matches a long quote by its first and last words", () => {
    expect(sourceHref(page, "Leave a message and we will call you back within one day")).toBe(`${page}#:~:text=Leave%20a%20message%20and,back%20within%20one%20day`);
  });

  it("drops markdown the page does not show", () => {
    expect(sourceHref(page, "**Call** [our office](tel:555)")).toBe(`${page}#:~:text=Call%20our%20office`);
  });

  it("keeps the page's own anchor, and opens the page alone without a quote", () => {
    expect(sourceHref(`${page}#hours`, "Open daily")).toBe(`${page}#hours:~:text=Open%20daily`);
    expect(sourceHref(page, null)).toBe(page);
  });

  it("links only web pages", () => {
    for (const s of [null, undefined, "", "Maps listing", "javascript:alert(1)"]) expect(sourceHref(s, "x")).toBeNull();
  });
});

it("links a website however it was typed", () => {
  expect(websiteHref("ridge.example")).toBe("https://ridge.example");
  expect(websiteHref("http://ridge.example/a")).toBe("http://ridge.example/a");
  expect(websiteHref("none")).toBeNull();
  expect(websiteHref("")).toBeNull();
  expect(hostOf("https://www.ridge.example/a")).toBe("ridge.example");
});
