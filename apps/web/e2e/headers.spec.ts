import { expect, test } from "@playwright/test";
import { base } from "./helpers";

test("pages and answers carry the browser protection headers", async ({ request }) => {
  for (const path of ["/sign-in", "/api/share"]) {
    const headers = (await request.get(`${base()}${path}`)).headers();
    expect(headers["strict-transport-security"], path).toMatch(/^max-age=\d{8}$/);
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'self'");
    expect(headers["x-frame-options"], path).toBe("SAMEORIGIN");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"], path).toContain("microphone=(self)");
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});
