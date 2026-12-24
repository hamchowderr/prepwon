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
  // Read from the website their work email points to; nothing to type.
  await expect(page.getByLabel('Company name')).toHaveValue('My Agency', { timeout: 20_000 });
  await expect(page.getByLabel('What Your Company Does')).toHaveValue(/Builds automations/);
  await shot('2-company');
  await page.getByRole('button', { name: 'Confirm And Continue' }).click();

  const sell = page.getByRole('form', { name: 'What you sell' });
  await expect(sell.getByRole('button', { name: 'Save And Add 4 Services' })).toBeVisible();
  await shot('3-services');
  await sell.getByRole('button', { name: 'Save And Add 4 Services' }).click();

  await page.waitForURL(/\/app\/setup\/industries$/);
  await page.getByRole('checkbox', { name: 'Roofing' }).check();
  await shot('4-industries');
  await page.getByRole('button', { name: 'Save And Continue' }).click();

  await page.waitForURL(/\/app\/setup\/calendar$/);
  await shot('5-connect-calendar');
  await page.getByRole('button', { name: 'Connect Google Calendar' }).click();
  await expect(page.getByRole('heading', { name: 'Google Calendar Opens Here' })).toBeVisible();
  await shot('6-google');
  await page.getByRole('link', { name: 'Continue' }).click();
  await page.waitForURL(/\/app\/calendar/);
  await expect(page.getByText(/Bots? Scheduled/)).toBeVisible();
  await shot('7-calendar');

  // What setup saved is in Playbooks.
  await page.goto('/app/playbooks');
  await expect(page.getByRole('list', { name: 'Your services' }).getByRole('button')).toHaveCount(4);
  await expect(page.getByRole('list', { name: 'Your industries' }).getByRole('button')).toHaveText([/Roofing/]);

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
