import { expect, test } from "@playwright/test";
import { base, finishTypedNotes, seedCallNotes, seedCallsList, seedComputerRecording, seedPastCall, seedPlanHeard, seedPracticeCalls, signUp } from "./helpers";
import { expectPanelsClosed, recordPanels } from "./panel-record";

test("notes written after a call show on its report, and the notice links there", async ({ page }) => {
  test.setTimeout(90_000);
  await recordPanels(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const company = `Notes Agency ${Date.now()}`;
  await signUp(page, `owner-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallNotes(company);
  await seedPlanHeard(company);
  await seedPracticeCalls(company);

  await page.goto(`${base()}/app`);
  await page.getByRole("button", { name: "Notices, 1 new" }).click();
  await page.getByRole("dialog", { name: "Notices" }).getByRole("link", { name: /Notes from your call are ready/ }).click();
  await page.waitForURL(/\/app\/report\/bk1/);

  const notes = page.getByRole("region", { name: "Call Notes" });
  await expect(notes.getByText("Ready", { exact: true })).toBeVisible();
  await expect(notes.getByText("Dana runs Ridge Roofing with two crews.", { exact: false })).toBeVisible();
  await expect(notes.getByText("You: Send the follow-up page with prices (today)")).toBeVisible();
  await expect(notes.getByText("Also Decides: business partner")).toBeVisible();
  await expect(notes.getByText("Saved To CRM")).toBeVisible();
  // A day was agreed, so there is nothing to propose.
  await expect(notes.getByRole("button", { name: "Propose Two Times" })).toHaveCount(0);

  // The same things practice looks for, with both results side by side.
  const review = page.getByRole("region", { name: "Real Call Review" });
  await expect(review.getByText("3 of 5 numbers · Rep spoke 41% of the words")).toBeVisible();
  await expect(review.getByText("1 Pushback", { exact: true })).toBeVisible();
  // The four parts are short cards, two by two: each row starts and ends together.
  await page.setViewportSize({ width: 1440, height: 900 });
  const cards = await Promise.all(["Call Outcome", "Follow-Up Page", "Call Notes", "Real Call Review"].map(async (title) => (await page.locator("section", { has: page.getByRole("heading", { name: title, level: 2 }) }).boundingBox())!));
  for (const [left, right] of [[cards[0]!, cards[1]!], [cards[2]!, cards[3]!]] as const) {
    expect(Math.round(left.y)).toBe(Math.round(right.y));
    expect(Math.round(left.height)).toBe(Math.round(right.height));
    expect(Math.round(left.width)).toBe(Math.round(right.width));
  }
  await notes.getByRole("button", { name: "Read All Notes" }).click();
  await expect(page.getByRole("dialog", { name: "Call Notes" }).getByText("Agreed", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Call Notes" })).toContainText("What Made Them Book: “A neighbor told me you fixed this for them.”");
  await expect(page.getByRole("dialog", { name: "Call Notes" })).toContainText("Before They Can StartContract review (their lawyer)");
  await expect(page.getByRole("dialog", { name: "Call Notes" })).toContainText("A Time It Happened“Last Tuesday a lady rang about a leak");
  await expect(page.getByRole("dialog", { name: "Call Notes" })).toContainText("What They Tried Before“We paid an answering service, and they got the addresses wrong.”");
  await expect(page.getByRole("dialog", { name: "Call Notes" })).toContainText("How The Plan Sounded7 out of 10 “Probably a seven”To make it a 10 “I want to know the crews will use it”");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/example-notes.png` });
  await page.keyboard.press("Escape");
  await expectPanelsClosed(page, "Escape closes the notes");
  await expect(page).toHaveURL(/\/app\/report\/bk1/);
  await review.getByRole("button", { name: "Read What Was Said" }).click();
  const said = page.getByRole("dialog", { name: "What Was Said" });
  const row = (name: string) => said.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
  const problem = row("Problem · Conversion");
  await expect(problem.getByLabel("Missed in practice")).toBeVisible();
  await expect(problem.getByLabel("Found on the real call")).toBeVisible();
  await expect(problem.getByText("“Half of them go to voicemail, and most never call back.”")).toBeVisible();
  await expect(row("Problem · Average Sale").getByLabel("Not covered in practice")).toBeVisible();
  await expect(row("Repeat Purchases").getByText("“How many times does a customer buy from you in a year?”")).toBeVisible();
  await expect(row("A Real Example").getByLabel("Found on the real call")).toBeVisible();
  await expect(row("Next Step").getByLabel("Found in practice")).toBeVisible();
  await expect(row("Someone Else Decides")).toContainText("Owner: “I would have to ask my brother, he owns half of it.”Rep: No reply to it.Ask back:");

  const shots = process.env.SHOTS_DIR;
  for (const width of [1440, 768, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 780 : 900 });
    for (const path of ["/app", "/app/report/bk1"]) {
      await page.goto(base() + path);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
      if (shots) await page.screenshot({ path: `${shots}/notes${path.replaceAll("/", "-")}-${width}.png`, fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});

test("a recording saved to the wrong call moves to the right one, and says what stays behind", async ({ page }) => {
  test.setTimeout(90_000);
  const company = `Wrong Call Agency ${Date.now()}`;
  await signUp(page, `wrong-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallsList(company);
  await seedCallNotes(company);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base()}/app/report/bk1`);
  const notes = page.getByRole("region", { name: "Call Notes" });
  await expect(notes.getByText("Ready", { exact: true })).toBeVisible();
  // The bot's own recording was in this call's meeting.
  await expect(notes.getByRole("button", { name: "Wrong Call?" })).toHaveCount(0);

  await seedComputerRecording(company);
  await page.reload();
  const shot = async (name: string) => {
    if (!process.env.SHOTS_DIR) return;
    for (const [width, height] of [[360, 780], [1440, 900]] as const) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: `${process.env.SHOTS_DIR}/wrong-call-${name}-${width}.png`, animations: "disabled" });
    }
  };
  expect(await page.evaluate(() => [document.documentElement.scrollHeight <= window.innerHeight, document.documentElement.scrollWidth <= window.innerWidth])).toEqual([true, true]);
  await shot("card");
  await notes.getByRole("button", { name: "Wrong Call?" }).click();
  const list = page.getByRole("dialog", { name: "Which Call Was This?" });
  const move = list.getByRole("button", { name: "Move Recording" });
  await expect(list.getByRole("radio")).toHaveCount(3);
  await expect(move).toBeDisabled();
  await list.getByRole("radio", { name: /Dana Ortiz/ }).check();
  await move.click();
  await expect(list.getByRole("alert")).toHaveText("That call already has its own notes. Pick another call.");
  await shot("list");
  await list.getByRole("radio", { name: /Lee Park/ }).check();
  await move.click();

  // What stays behind is still there to read, until the rep closes it.
  const moved = page.getByRole("dialog", { name: "Recording Moved" });
  await expect(moved.getByRole("listitem")).toHaveText("The old note about this call is still on Dana Ortiz in your CRM. Remove it there.");
  await shot("moved");
  await page.keyboard.press("Escape");
  await expect(notes).toHaveCount(0);
  await page.goto(`${base()}/app/report/cl3`);
  await expect(notes.getByText("Writing", { exact: true })).toBeVisible();
});

test("a call nobody recorded asks for what was said, then writes the notes and offers the page", async ({ page }) => {
  test.setTimeout(90_000);
  const company = `Typed Agency ${Date.now()}`;
  await signUp(page, `typed-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.goto(`${base()}/app/report/bk1`);

  const form = page.getByRole("region", { name: "What Was Said On The Call" });
  await form.getByRole("button", { name: "Write The Notes And The Page" }).click();
  await expect(form.getByRole("alert")).toHaveText("Write what was said on the call first.");
  await form.getByRole("textbox").fill("Dana wants both crews full by spring. Half the calls go to voicemail.");
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/typed-notes.png`, fullPage: true });
  await form.getByRole("button", { name: "Write The Notes And The Page" }).click();

  const notes = page.getByRole("region", { name: "Call Notes" });
  await expect(notes.getByText("from what you typed", { exact: false })).toBeVisible();
  await expect(form).toHaveCount(0);
  // Pressing Write here would race the page being written.
  await expect(page.getByRole("button", { name: "Write The Follow-Up Page" })).toHaveCount(0);

  // The page looks again by itself: no reload.
  await finishTypedNotes(company);
  await expect(notes.getByText("Ready", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Write The Follow-Up Page" })).toBeVisible();
});

test("a call recorded elsewhere is added as a transcript or a file, once the rep says who they are", async ({ page }) => {
  test.setTimeout(90_000);
  const company = `Elsewhere Agency ${Date.now()}`;
  await signUp(page, `elsewhere-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await page.goto(`${base()}/app/report/bk1`);
  const form = page.getByRole("region", { name: "What Was Said On The Call" });
  const shot = async (name: string) => {
    if (!process.env.SHOTS_DIR) return;
    for (const [width, height] of [[1440, 900], [360, 780]] as const) {
      await page.setViewportSize({ width, height });
      await form.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${process.env.SHOTS_DIR}/elsewhere-${name}-${width}.png` });
    }
  };
  const fits = async (step: string) => {
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${step} at ${width}px`).toBe(true);
    }
  };

  await form.getByRole("tab", { name: "Paste Transcript" }).click();
  await form.getByRole("button", { name: "Next" }).click();
  await expect(form.getByRole("alert")).toHaveText("Paste the transcript first.");
  await form.getByLabel("Transcript", { exact: true }).fill("we talked about the phones for a while");
  await form.getByRole("button", { name: "Next" }).click();
  await expect(form.getByRole("alert")).toContainText("Two speakers were not found.");
  const said = "Sam Rivera  0:05\nThanks for your time, Dana.\nDana Ortiz  0:09\nHalf our calls go to voicemail.";
  await form.getByLabel("Transcript", { exact: true }).fill(said);
  await fits("transcript");
  await shot("transcript");
  await form.getByRole("button", { name: "Next" }).click();
  await expect(form.getByRole("checkbox")).toHaveCount(2);
  await expect(form.getByText("“Half our calls go to voicemail.”")).toBeVisible();
  await form.getByRole("button", { name: "Back" }).click();

  // What was pasted is still there; a file asks the same question.
  await expect(form.getByLabel("Transcript", { exact: true })).toHaveValue(said);
  await form.getByRole("tab", { name: "Add Recording" }).click();
  await fits("recording");
  await shot("recording");
  await form.getByLabel("Call Recording").setInputFiles({ name: "cat.png", mimeType: "image/png", buffer: Buffer.from("noise") });
  await expect(form.getByRole("alert")).toHaveText("That file could not be read. Use an MP3, M4A, WAV or MP4 file of the call.");
  await form.getByLabel("Call Recording").setInputFiles({ name: "call.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("audio") });
  await form.getByRole("button", { name: "Write The Notes And The Page" }).click();
  await expect(form.getByRole("alert")).toHaveText("Pick which speaker is you.");
  await form.getByRole("checkbox", { name: /Speaker 1/ }).check();
  await fits("speakers");
  await shot("speakers");
  await form.getByRole("button", { name: "Write The Notes And The Page" }).click();
  const notes = page.getByRole("region", { name: "Call Notes" });
  await expect(notes.getByText("The transcript is being turned into notes.", { exact: false })).toBeVisible();
  await expect(form).toHaveCount(0);
});

test("a real call's failed review can be written again, and says so when it cannot start", async ({ page }) => {
  const company = `Review Agency ${Date.now()}`;
  await signUp(page, `review-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallNotes(company, "failed");
  await page.goto(`${base()}/app/report/bk1`);
  const review = page.getByRole("region", { name: "Real Call Review" });
  await review.getByRole("button", { name: "Write The Review Again" }).click();
  // The test's API server has no such call to write.
  await expect(review.getByText("The review could not be started again.", { exact: false })).toBeVisible();
});

test("a recorded call plays from its report, and from a quote's moment", async ({ page }) => {
  const company = `Recorded Agency ${Date.now()}`;
  await signUp(page, `recorded-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallNotes(company, "ready", true);
  await page.goto(`${base()}/app/report/bk1`);
  const review = page.getByRole("region", { name: "Real Call Review" });
  const said = page.getByRole("dialog", { name: "What Was Said" });
  const sound = page.getByLabel("The Call's Sound");
  await expect(page.getByRole("button", { name: "Play The Call" })).toHaveCount(1);
  await expect(sound).toHaveCount(0);
  await review.getByRole("button", { name: "Read What Was Said" }).click();
  // The player moves beside the quotes. Only a quote whose line is known has a moment.
  await expect(page.getByRole("button", { name: "Play The Call" })).toHaveCount(1);
  await expect(said.getByRole("button", { name: /^Hear It/ })).toHaveCount(2);
  await said.getByRole("button", { name: "Hear It · 0:04" }).click();
  await expect.poll(() => sound.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThanOrEqual(4);
  await sound.evaluate((a: HTMLAudioElement) => a.pause());
  await page.keyboard.press("Escape");
  await expect(said).toHaveCount(0);
  await expect(sound).toHaveCount(1);
  const shots = process.env.SHOTS_DIR;
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `recording at ${width}px`).toBe(true);
    if (shots) await page.screenshot({ path: `${shots}/recording-${width}.png`, fullPage: true });
    // Sized to what it says, not to the page.
    expect((await review.boundingBox())!.width).toBeLessThanOrEqual(768);
  }
  await review.getByRole("button", { name: "Delete Sound" }).click();
  await review.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(review.getByText("The recording was deleted.")).toBeVisible();
  await review.getByRole("button", { name: "Read What Was Said" }).click();
  await expect(said.getByText("The recording was deleted.")).toBeVisible();
  await expect(said.getByRole("button", { name: /^Hear It/ })).toHaveCount(0);
});

test("a call recorded in two parts plays each, and a quote from its own part", async ({ page }) => {
  const company = `Two Part Agency ${Date.now()}`;
  await signUp(page, `two-parts-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallNotes(company, "ready", true);
  await page.route("**/api/calls/bk1/recording", async (route) => {
    const sound = await (await route.fetch()).json();
    // The quote at 0:04 is one second into the second part.
    await route.fulfill({ json: { ...sound, parts: [{ url: sound.url, from: 0 }, { url: `${sound.url}?second`, from: 3 }] } });
  });
  await page.goto(`${base()}/app/report/bk1`);
  const review = page.getByRole("region", { name: "Real Call Review" });
  const sound = page.getByLabel("The Call's Sound");
  await review.getByRole("button", { name: "Play The Call" }).click();
  const parts = page.getByRole("group", { name: "Parts Of The Recording" });
  await expect(parts.getByRole("button", { name: "Part 1 · 0:00" })).toHaveAttribute("aria-pressed", "true");
  await expect(sound).not.toHaveAttribute("src", /second/);
  await parts.getByRole("button", { name: "Part 2 · 0:03" }).click();
  await expect(sound).toHaveAttribute("src", /second/);
  await parts.getByRole("button", { name: "Part 1 · 0:00" }).click();
  await expect(sound).not.toHaveAttribute("src", /second/);
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (process.env.SHOTS_DIR) await review.screenshot({ path: `${process.env.SHOTS_DIR}/two-parts.png` });
  await review.getByRole("button", { name: "Read What Was Said" }).click();
  await page.getByRole("dialog", { name: "What Was Said" }).getByRole("button", { name: "Hear It · 0:04" }).click();
  await expect(sound).toHaveAttribute("src", /second/);
  await expect.poll(() => sound.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThanOrEqual(1);
});

test("a call with no recording shows no player", async ({ page }) => {
  const company = `Unrecorded Agency ${Date.now()}`;
  await signUp(page, `unrecorded-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallNotes(company);
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("button", { name: "Read What Was Said" }).click();
  await expect(page.getByRole("dialog", { name: "What Was Said" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Play The Call|Hear It)/ })).toHaveCount(0);
});

test("a call that ended with no next step has a short email proposing two times", async ({ page }) => {
  const company = `Open Agency ${Date.now()}`;
  await signUp(page, `open-${Date.now()}@agency.example`, company);
  await seedPastCall(company);
  await seedCallNotes(company, "ready", false, false);
  await page.goto(`${base()}/app/report/bk1`);
  await page.getByRole("region", { name: "Call Notes" }).getByRole("button", { name: "Propose Two Times" }).click();
  const panel = page.getByRole("dialog", { name: "Propose Two Times" });
  await panel.getByLabel("First Time").fill("2027-03-02T09:30");
  await panel.getByLabel("Second Time").fill("2027-03-03T15:00");
  const email = panel.getByRole("region", { name: "Email" });
  await expect(email).toContainText("Hi Dana,");
  await expect(email).toContainText("- Tuesday, March 2 at 9:30 AM");
  await expect(email).toContainText("- Wednesday, March 3 at 3:00 PM");
  const href = decodeURIComponent((await panel.getByRole("link", { name: "Open In Email" }).getAttribute("href"))!);
  expect(href).toContain("mailto:dana@");
  expect(href).toContain("Tuesday, March 2 at 9:30 AM");
  const shots = process.env.SHOTS_DIR;
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    if (shots) await page.screenshot({ path: `${shots}/two-times-${width}.png` });
  }
});
