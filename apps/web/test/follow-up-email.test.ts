import { describe, expect, it } from "vitest";
import { mailtoHref } from "@/components/app/follow-up-email";

describe("mailtoHref", () => {
  it("opens the draft in the rep's mail app with every part encoded", () => {
    expect(mailtoHref("dana@ridge.test", "Your plan & next step", "Hi Dana,\n\nhttps://app.test/f/o/b?token=a&b")).toBe(
      "mailto:dana%40ridge.test?subject=Your%20plan%20%26%20next%20step&body=Hi%20Dana%2C%0A%0Ahttps%3A%2F%2Fapp.test%2Ff%2Fo%2Fb%3Ftoken%3Da%26b",
    );
  });

  it("leaves the address empty when the booking has none", () => {
    expect(mailtoHref(null, "Hi", "Body")).toBe("mailto:?subject=Hi&body=Body");
  });
});
