import { expect, test } from "@playwright/test";
import { CALL_ID } from "./api-stub";
import { base, seedPastCall, signUp, watch } from "./helpers";

test("every page runs its own scripts and refuses code hidden in its markup", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  watch(page, errors);
  const company = `Policy Agency ${Date.now()}`;
  await signUp(page, `policy-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  const own = ["/app", "/app/calendar", "/app/calls", "/app/connections", "/app/deals", "/app/live", "/app/playbooks", "/app/practice", "/app/report", "/app/settings", "/app/report/bk1", "/app/practice/bk1", `/app/live/${CALL_ID}`, "/app/live/sample"];
  for (const path of [...own, "/f/org/bk1?token=wrong", "/a/org/bk1?token=wrong", "/screen/org/none?token=wrong", "/nowhere"]) {
    const res = (await page.goto(base() + path))!;
    const policy = (await res.allHeaders())["content-security-policy"]!;
    expect(policy, path).toContain("'strict-dynamic'");
    // React has taken the page over, so the page's own scripts ran.
    await expect.poll(() => page.evaluate(() => Object.keys(document.body).some((k) => k.startsWith("__react"))), path).toBe(true);
    expect(errors, path).toEqual([]);

    const ran = await page.evaluate(async () => {
      const w = window as { injected?: string[] };
      w.injected = [];
      // As markup an attacker got into the page.
      document.body.insertAdjacentHTML("beforeend", `<img src="data:," onerror="window.injected.push('handler')"><a id="bad" href="javascript:void window.injected.push('link')">x</a>`);
      document.getElementById("bad")!.click();
      await new Promise((r) => setTimeout(r, 200));
      return w.injected;
    });
    expect(ran, path).toEqual([]);
    expect(errors.length, path).toBeGreaterThan(0);
    errors.length = 0;
  }
});

test("a script tag written into the page's HTML is refused", async ({ page }) => {
  await page.route("**/sign-in", async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace("</body>", `<script>window.injected=1</script><script src="/injected.js"></script></body>`);
    await route.fulfill({ response: res, body });
  });
  let asked = false;
  await page.route("**/injected.js", (route) => {
    asked = true;
    return route.fulfill({ contentType: "text/javascript", body: "window.injected=2" });
  });
  await page.goto(`${base()}/sign-in`);
  await page.getByLabel("Work email").fill("not an email");
  expect(await page.content()).toContain("/injected.js");
  expect(await page.evaluate(() => (window as { injected?: number }).injected)).toBeUndefined();
  expect(asked).toBe(false);
});
