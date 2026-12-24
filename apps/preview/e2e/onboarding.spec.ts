import { expect, test } from '@playwright/test';

test('a new user goes from sign-up to a first report', async ({ page }, info) => {
  test.slow();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name: string) => {
    if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/onboarding-${name}.png` });
  };
  const email = `new-${info.workerIndex}-${Date.now()}@myagency.test`;
  const box = page.locator('#preview-bar');

  await page.goto('/');
  await page.getByRole('button', { name: 'Start As A New User' }).click();
  // Over a real network the form can be typed into before it is ready, which clears it.
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Work email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in code' }).click();
  await page.getByRole('button', { name: 'Join the Waitlist' }).click();
  await expect(page.getByRole('heading', { name: "You're on the List" })).toBeVisible();
  await shot('1-waitlist');

  // The operator's step, done from the Preview box.
  await expect(box).toContainText(`${email} is on the waitlist`);
  await box.getByRole('button', { name: 'Approve This Email' }).click();
  await expect(box).toContainText(`Sign-in code emailed to ${email}`);
  await page.getByLabel('Sign-in code').fill((await box.locator('b').innerText()).trim());

  await page.waitForURL(/\/app\/setup$/);
  await page.getByLabel('Company name').fill('My Agency');
  await page.getByLabel(/website/i).fill('myagency.test');
  await shot('2-company');
  await page.getByRole('button', { name: 'Continue to Prepwon' }).click();

  const sell = page.getByRole('form', { name: 'What you sell' });
  await expect(sell.getByLabel('What Your Company Does')).toHaveValue(/Builds automations/);
  await shot('3-services');
  await sell.getByRole('button', { name: 'Save And Add 4 Services' }).click();

  await page.waitForURL(/\/app\/playbooks/);
  await expect(page.getByText('Speed to Lead').first()).toBeVisible();
  await page.getByRole('button', { name: 'Add Industry', exact: true }).click();
  await page.getByRole('button', { name: 'Add Roofing' }).click();
  await expect(page.getByRole('button', { name: 'Add Roofing' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Done' }).click();
  await shot('4-industries');

  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Get Your First Report' })).toBeVisible();
  await shot('5-home');
  await page.goto('/app/calendar');
  await page.getByRole('button', { name: 'Connect Google Calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Google Calendar Opens Here' })).toBeVisible();
  await shot('6-google');
  await page.getByRole('link', { name: 'Continue' }).click();
  await page.waitForURL(/\/app\/calendar/);
  await expect(page.getByText(/Bots? Scheduled/)).toBeVisible();
  await shot('7-calendar');

  // The coming calls' reports are written while they watch.
  await expect(async () => {
    await page.goto('/app');
    await expect(page.getByRole('region', { name: 'Coming Up' }).getByRole('link', { name: /Cedar Ridge Roofing/ })).toContainText('Report Ready', { timeout: 1_000 });
  }).toPass({ timeout: 25_000 });
  await shot('8-home-with-calls');
  await page.getByRole('region', { name: 'Coming Up' }).getByRole('link', { name: /Cedar Ridge Roofing/ }).click();
  await expect(page.getByRole('heading', { name: 'Questions To Ask' })).toBeVisible();
  await shot('9-report');
  expect(errors).toEqual([]);
});
