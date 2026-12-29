import { expect, type Page, test } from '@playwright/test';

const PAGES: [path: string, shows: string | RegExp][] = [
  ['/app', 'Won This Month'],
  ['/app/calls', 'Whitlock Family Law'],
  ['/app/report', 'Whitlock Family Law'],
  ['/app/practice', 'Who Do You Want To Call?'],
  ['/app/deals', 'Win Rate By Playbook'],
  ['/app/deals/answers', 'On The Live Panel'],
  ['/app/deals/why', 'I missed a repipe last week'],
  ['/app/first-clients', 'Nina Castillo'],
  ['/app/calendar', /Bots Scheduled/],
  ['/app/playbooks', 'Speed to Lead'],
  ['/app/connections', 'HubSpot'],
  ['/app/live', 'Whitlock Family Law'],
  ['/app/settings', 'Northline Automation'],
  ['/app/admin/beta', 'theo@voicewell.example'],
];

async function open(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open The Filled-In App' }).click();
  await page.waitForURL(/\/app$/);
}

for (const [size, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]] as const)
  test(`every page of the filled-in app has something on it (${size})`, async ({ page }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(viewport);
    await open(page);
    const check = async (path: string, shows: string | RegExp) => {
      await page.goto(path);
      await expect(page.getByText(shows).filter({ visible: true }).first(), path).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} scrolls sideways`).toBeLessThanOrEqual(viewport.width);
    };
    for (const [path, shows] of PAGES) await check(path, shows);

    // The fullest report: six services, and six parts that open beside it.
    await page.goto('/app/report');
    await page.getByRole('link', { name: /Whitlock Family Law/ }).first().click();
    await expect(page.getByRole('region', { name: 'Where To Look First' }).getByRole('listitem')).toHaveCount(6);
    if (size === 'desktop') expect(await page.evaluate(() => document.documentElement.scrollHeight), 'The report scrolls').toBeLessThanOrEqual(viewport.height);

    await page.goto('/app/report');
    await page.getByRole('button', { name: /^Past/ }).click();
    await expect(page.getByText('Coastal Shine Cleaning').filter({ visible: true }).first()).toBeVisible();

    await page.goto('/app/deals');
    await expect(page.getByRole('region', { name: "The Team's Calls" })).toContainText('2 with no outcome yet');
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/filled-deals-${size}.png`, fullPage: true });
    // The filled-in page fits a laptop, with the older deals a page away.
    if (size === 'desktop') expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(viewport.height);
    await page.goto('/app/deals/answers');
    await expect(page.getByRole('list', { name: 'Replies' })).toBeVisible();
    if (size === 'desktop') expect(await page.evaluate(() => document.documentElement.scrollHeight), 'Answers That Worked scrolls').toBeLessThanOrEqual(viewport.height);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/filled-answers-${size}.png`, fullPage: true });
    await page.goto('/app/deals/why');
    await expect(page.getByRole('list', { name: 'Their Reasons' }).getByRole('listitem')).toHaveCount(5);
    if (size === 'desktop') expect(await page.evaluate(() => document.documentElement.scrollHeight), 'Why People Book scrolls').toBeLessThanOrEqual(viewport.height);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/filled-why-${size}.png`, fullPage: true });
    await page.goto('/app/deals');
    const deals = page.getByRole('region', { name: 'Every Deal' });
    await expect(deals.getByRole('listitem')).toHaveCount(5);
    await deals.getByRole('link', { name: 'Next Page' }).click();
    await expect(deals.getByText('Oakline Property Management')).toBeVisible();
    await deals.getByRole('link', { name: 'Previous Page' }).click();
    await page.getByRole('link', { name: /Gloss Garage Detailing/ }).first().click();
    // Deals says Accepted too, so wait for the call's own page and its last card before measuring.
    await expect(page.getByRole('region', { name: 'Real Call Review' }).getByRole('button', { name: 'Read What Was Said' })).toBeVisible();
    await expect(page.getByText('Accepted').first()).toBeVisible();
    // A closed deal has the most to show after its call, and still fits a laptop screen.
    if (size === 'desktop') expect(await page.evaluate(() => document.documentElement.scrollHeight), 'After The Call scrolls').toBeLessThanOrEqual(viewport.height);
    const prospectPage = await page.locator('a[href*="/f/"]').first().getAttribute('href');
    const audit = await page.locator('a[href*="/a/"]').first().getAttribute('href');
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/filled-after-call-${size}.png`, fullPage: true });
    // What they wrote on the booking form is for the rep alone.
    const theirForm = page.getByText('How do customers reach you today?');
    await check(prospectPage!, 'A Plan For Gloss Garage Detailing');
    await expect(theirForm).toHaveCount(0);
    await check(audit!, 'Where Gloss Garage Detailing Can Lose Enquiries');
    await expect(theirForm).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Fix This First' }).getByText('This audit costs $500.')).toBeVisible();
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/filled-audit-${size}.png`, fullPage: true });
    // An open deal whose page has two ways to start fits as well.
    await page.goto('/app/report');
    await page.getByRole('button', { name: /^Past/ }).click();
    await page.getByRole('link', { name: /Coastal Shine Cleaning/ }).first().click();
    await expect(page.getByRole('region', { name: 'Services On The Page' })).toContainText('Full Plan');
    if (size === 'desktop') expect(await page.evaluate(() => document.documentElement.scrollHeight), 'An open deal scrolls').toBeLessThanOrEqual(viewport.height);

    await page.goto('/app/first-clients');
    // Two follow-ups are due and ten messages a day are the most, so eight are left after the two written today.
    await expect(page.locator('#main').getByText('2 of 10 written')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Write Today' }).getByText('Follow-Up', { exact: true })).toHaveCount(2);
    if (size === 'desktop') expect(await page.evaluate(() => document.documentElement.scrollHeight), 'First Clients scrolls').toBeLessThanOrEqual(viewport.height);
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/filled-first-clients-${size}.png`, fullPage: true });

    await page.goto('/app/live');
    await page.getByRole('link', { name: /Whitlock Family Law/ }).first().click();
    await page.getByRole('tab', { name: 'Transcript' }).click();
    await expect(page.getByText('I want my paralegal doing paralegal work').filter({ visible: true }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

test("what a prospect wrote on the booking form opens from the report", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.goto('/app/report');
  await page.getByRole('link', { name: /Whitlock Family Law/ }).first().click();
  await page.waitForURL(/\/app\/report\/./);
  await page.getByRole('button', { name: /^What They Wrote/ }).click();
  const wrote = page.getByRole('dialog', { name: 'What They Wrote' });
  await expect(wrote.getByRole('term')).toHaveText(['What would you like help with?', 'How do customers reach you today?']);
  await expect(wrote.getByRole('definition').first()).toContainText('paralegal');
});

test('the Calls page fits the window at any text size', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1920, height: 960 });
  await open(page);
  // The example reports are still being written for a few seconds after the app opens, and finished ones make taller cards.
  await expect(async () => {
    await page.goto('/app/calls');
    await expect(page.getByText('Likely Problems').first()).toBeVisible({ timeout: 1000 });
    await expect(page.getByText('Researching', { exact: true })).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 45_000 });
  // Written out on a large window, and a count on a small one.
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.getByText('Likely Problems')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^\d+ Problems$/ }).first()).toBeVisible();
  const scrolls = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  for (const scale of ['sm', '', 'lg']) {
    await page.evaluate((s) => document.documentElement.setAttribute('data-pw-scale', s), scale);
    for (const [width, height] of [[1920, 960], [1680, 900], [1440, 780], [1280, 720]] as const) {
      await page.setViewportSize({ width, height });
      for (const tab of ['Upcoming', 'Past', 'Cancelled']) {
        await page.getByRole('button', { name: new RegExp(`^${tab}`) }).click();
        await expect.poll(scrolls, `${tab} at ${width} by ${height}, text ${scale || 'normal'}`).toBeLessThanOrEqual(0);
      }
    }
  }
});

const LATER = [
  { what: 'a deal gone quiet', shot: 'quiet', notice: 'Verde Hair Studio has gone quiet.', card: 'This Deal Has Gone Quiet', body: /We do not have a list to call/, to: 'Camila' },
  { what: 'a client ready for more', shot: 'next', notice: 'Oakline Property Management may be ready for one more service.', card: 'Next Offer: Speed to Lead', body: /Me, when I get to it/, to: 'Helen' },
];
for (const { what, shot, notice, card, body, to } of LATER)
  for (const width of [1440, 390, 360])
    test(`${what} opens from the bell with its email (${width})`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      await open(page);
      await page.getByRole('button', { name: /^Notices/ }).first().click();
      await page.getByText(notice).click();
      await page.waitForURL(/\/app\/report\//);
      await expect(page.getByText(card)).toBeVisible();
      const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await fits();
      const picture = async (name: string) => {
        if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${shot}-${name}-${width}.png`, animations: 'disabled' });
      };
      await picture('card');
      if (width === 1440) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
      await page.getByRole('button', { name: /Read The New Email/ }).click();
      const panel = page.getByRole('dialog', { name: 'New Email' });
      await panel.getByLabel('Subject').fill('One more thing');
      await expect(panel.getByRole('textbox', { name: 'Email' })).toHaveValue(body);
      await expect(panel.getByRole('link', { name: 'Open In Email' })).toHaveAttribute('href', new RegExp(`^mailto:.+subject=One%20more%20thing&body=Hi%20${to}`));
      await fits();
      await picture('email');
    });

test('a practice call runs to its review', async ({ page }) => {
  test.slow();
  await open(page);
  await page.goto('/app/practice');
  await page.getByRole('button', { name: 'Start The Call' }).click();
  await expect(page.getByText('On The Call')).toBeVisible();
  await page.getByRole('button', { name: 'End Call' }).click();
  await page.getByRole('link', { name: 'See The Review' }).click();
  // What was said arrives a few seconds after the call began.
  await expect(page.getByText('The Five Numbers').first()).toBeVisible({ timeout: 25_000 });
});

test('connecting a CRM comes back connected', async ({ page }) => {
  await open(page);
  await page.goto('/app/connections?open=salesforce');
  await page.getByRole('button', { name: 'Connect Salesforce' }).click();
  await expect(page.getByRole('heading', { name: 'Salesforce Opens Here' })).toBeVisible();
  await page.getByRole('link', { name: 'Continue' }).click();
  await page.waitForURL(/\/app\/connections/);
  await expect(page.getByText('Salesforce is connected.')).toBeVisible();
});

test('opens for more visitors in an hour than one email may have sign-in codes', async ({ request }) => {
  test.slow();
  for (let visitor = 1; visitor <= 7; visitor++) {
    const res = await request.post('/preview/filled', { maxRedirects: 0 });
    expect(res.status(), `visitor ${visitor}`).toBe(303);
  }
});

for (const width of [1440, 390, 360])
  test(`a client who has not paid opens from the bell, and can be marked as paid (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await open(page);
    await page.getByRole('button', { name: /^Notices/ }).first().click();
    const notice = page.getByText(/^Gloss Garage Detailing accepted your plan on .* and has not paid yet\. Call them/);
    await expect(notice).toBeVisible();
    const picture = async (name: string) => {
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/unpaid-${name}-${width}.png`, animations: 'disabled' });
    };
    await picture('notice');
    await notice.click();
    await page.waitForURL(/\/app\/report\//);
    await expect(page.getByText(/^Accepted by .*(Not paid yet|Paid on)/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 1440) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
    await page.getByText(/^Accepted by /).scrollIntoViewIfNeeded();
    await picture('panel');
    // The widths run side by side on one server, so only one of them changes the page.
    if (width !== 360) return;
    await page.getByRole('button', { name: 'Mark As Paid' }).click();
    await expect(page.getByText(/Paid on/)).toBeVisible();
    await page.getByRole('button', { name: 'Mark As Not Paid' }).click();
    await expect(page.getByText(/^Accepted by .*Not paid yet/)).toBeVisible();
  });

for (const width of [1440, 390, 360])
  test(`what has to happen after a yes shows with an open deal (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await open(page);
    await page.goto('/app/deals');
    await page.getByRole('region', { name: 'Every Deal' }).getByRole('link', { name: /Northside Plumbing/ }).click();
    await page.waitForURL(/\/app\/report\//);
    await expect(page.getByText('Contract review (their lawyer)')).toBeVisible();
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/after-yes-${width}.png`, animations: 'disabled' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 1440) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
  });
