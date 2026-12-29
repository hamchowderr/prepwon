import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { openControlDb } from "@prepwon/db";
import { expect, type Page } from "@playwright/test";
import type { Trial } from "@prepwon/domain";

export const base = () => process.env.BASE_URL!;

/**
 * One press outside an open panel. Radix starts listening for one a moment after the panel appears,
 * so this waits for the panel to finish opening, as a person's hand does.
 */
export async function pressOutside(page: Page, x: number, y: number) {
  await page.getByRole("dialog").evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await page.mouse.click(x, y);
}

/** Keeps every error a page throws and every script or other part its policy refuses. */
export function watch(page: Page, errors: string[]) {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && m.text().includes("Content Security Policy")) errors.push(m.text());
  });
}

export async function codeFor(email: string): Promise<string> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    let text = "";
    try {
      text = readFileSync(process.env.PREPWON_TEST_MAILBOX!, "utf8");
    } catch {}
    const code = text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as { email: string; code?: string }).filter((m) => m.email === email && m.code).at(-1)?.code;
    if (code) return code;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No sign-in code for ${email}`);
}

export async function signUp(page: Page, email: string, company: string) {
  const n = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${n()}.${n()}.${n()}` });
  await page.goto(`${base()}/sign-in?website=agency.example`);
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await page.getByLabel("Sign-in code").fill(await codeFor(email));
  await page.waitForURL(/\/app\/setup/);
  await page.getByLabel("Company name").fill(company);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(`${base()}/app/setup/services`);
  await page.goto(`${base()}/app`);
}

/** A past booking with a finished report and two priced services, as the server's booking workflow writes them. */
export async function seedPastCall(company: string, trial?: Trial) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const startsAt = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const payload = { prospectName: "Dana Ortiz", prospectEmail: "dana@ridgeroofing.example", website: "https://ridgeroofing.example" };
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, starts_at) VALUES ('bk1', ?, ?, ?, ?, ?)",
      args: [startsAt, JSON.stringify(payload), payload.prospectEmail, payload.website, startsAt],
    });
    const report = {
      version: 1,
      prospect: { name: "Dana Ortiz", email: payload.prospectEmail, website: payload.website },
      company: { name: "Ridge Roofing Co", domain: "ridgeroofing.example", description: null },
      industry: "Roofing",
      facts: [],
      notFound: [],
      problems: [],
      focus: { lever: "conv", name: "Conversion", gain: 41600, playbook: "Roofing", source: "Usual figures" },
      fixes: [{ id: "sv1", name: "Missed-Call Text Back", lever: "conv", price: 1500 }],
      numbersToAsk: [],
      notes: [],
    };
    for (const [id, name, price] of [["sv1", "Missed-Call Text Back", 1500], ["sv2", "Review Requests", 900], ["sv3", "Online Booking", null]] as const)
      await db.execute({ sql: "INSERT INTO services (id, name, lever, does, price, created_at, updated_at) VALUES (?, ?, 'conv', 'Does it.', ?, ?, ?)", args: [id, name, price, startsAt, startsAt] });
    if (trial)
      await db.execute({
        sql: "INSERT INTO services (id, name, lever, does, price, monthly, trial, created_at, updated_at) VALUES ('sv4', 'Voice Agent', 'conv', 'Does it.', 3000, 600, ?, ?, ?)",
        args: [JSON.stringify(trial), startsAt, startsAt],
      });
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'bk1', 'ready', ?, ?, ?)", args: [JSON.stringify(report), startsAt, startsAt] });
  } finally {
    control.close();
  }
}

/** The recording of bk1 ended with nobody but the rep in the call. */
export async function seedMissedCall(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const at = new Date().toISOString();
    await (await control.openOrgDb(org.id)).execute({
      sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, missed, created_at, updated_at) VALUES ('c1', 'booking', 'bk1', 'bot-1', 'failed', 1, ?, ?)",
      args: [at, at],
    });
  } finally {
    control.close();
  }
}

/** Reviewed calls that met pushbacks: bk1 and three more about the price, one of them won, and one that wanted an email. */
export async function seedPushbacks(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const price = (rep: string | null) => ({ kind: "price", line: 4, owner: "That is a lot of money for us right now.", rep });
    const calls = [
      ["bk1", "Dana Ortiz", [price("It is worth it, trust me.")], "lost"],
      ["pb2", "Robin Example", [price("What if we start with the missed calls and add the rest once it pays?")], "won"],
      ["pb3", "Sam Example", [price(null), { kind: "email", line: 9, owner: "Just send me an email.", rep: "What should it cover?" }], null],
      ["pb4", "Lee Example", [price("What did you expect it to cost?")], "open"],
    ] as const;
    for (const [i, [id, name, pushbacks, stage]] of calls.entries()) {
      const at = new Date(Date.now() - (i + 3) * 60 * 60 * 1000).toISOString();
      await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING", args: [id, at, JSON.stringify({ prospectName: name }), `${id}@owner.example`, at] });
      await db.execute({
        sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, created_at, updated_at, review_status, review, reviewed_at) VALUES (?, 'booking', ?, 'bot', 'ready', ?, ?, 'ready', ?, ?)",
        args: [`note-${id}`, id, at, at, JSON.stringify({ repPercent: 40, numbers: [], problems: [], nextStep: null, pushbacks }), at],
      });
      if (stage) await db.execute({ sql: "INSERT INTO deals (booking_id, stage, updated_by, created_at, updated_at) VALUES (?, ?, 'u1', ?, ?)", args: [id, stage, at, at] });
    }
  } finally {
    control.close();
  }
}

/** Past calls whose owners said what made them book, and one who did not. */
export async function seedReasons(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const calls = [
      ["wb1", "Robin Example", "A friend told me you fixed this for her.", "won"],
      ["wb2", "Lee Example", "I saw your video about missed calls and it sounded exactly like our Mondays, with the phone ringing and nobody free to pick it up.", "not_fit"],
      ["wb3", "Sam Example", null, "won"],
      ["wb4", "Kim Example", "Our office manager quit.", null],
    ] as const;
    for (const [i, [id, name, booked, stage]] of calls.entries()) {
      const at = new Date(Date.now() - (i + 3) * 60 * 60 * 1000).toISOString();
      await db.execute({ sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at) VALUES (?, ?, ?, ?, ?)", args: [id, at, JSON.stringify({ prospectName: name }), `${id}@owner.example`, at] });
      await db.execute({
        sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, created_at, updated_at) VALUES (?, 'booking', ?, 'bot', 'ready', ?, ?, ?)",
        args: [`note-${id}`, id, JSON.stringify({ booked }), at, at],
      });
      if (stage) await db.execute({ sql: "INSERT INTO deals (booking_id, stage, updated_by, created_at, updated_at) VALUES (?, ?, 'u1', ?, ?)", args: [id, stage, at, at] });
    }
  } finally {
    control.close();
  }
}

/** A second call booked with bk1's prospect, with its report; bk1's page was sent and opened twice, and its live call heard two numbers. */
export async function seedSecondCall(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const at = new Date().toISOString();
    const startsAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, starts_at) SELECT 'bk2', ?, payload, prospect_email, prospect_website, ? FROM bookings WHERE id = 'bk1'",
      args: [at, startsAt],
    });
    const first = JSON.parse(String((await db.execute("SELECT content FROM reports WHERE booking_id = 'bk1'")).rows[0]!.content));
    const report = {
      ...first,
      questions: [
        { from: "limit", ask: "If fifty more jobs came in, could you do them?", why: "Shows whether crews or calls are the limit." },
        { from: "usual", ask: "What happens to a call while you are on a roof?", why: "Calls during jobs often go to voicemail." },
      ],
      numbersToAsk: [
        { lever: "leads", name: "Leads", question: "About how many enquiries do you get in a month?" },
        { lever: "sale", name: "Average sale", question: "What is a usual job worth?" },
        { lever: "conv", name: "Conversion", question: "Out of ten enquiries, how many become customers?" },
      ],
    };
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r2', 'bk2', 'ready', ?, ?, ?)", args: [JSON.stringify(report), at, at] });
    const notes = JSON.parse(String((await db.execute("SELECT notes FROM call_notes WHERE booking_id = 'bk1'")).rows[0]!.notes));
    notes.answered = [{ question: "What happens to a call while you are on a roof?", answer: "It goes to voicemail, and nobody calls back until night" }];
    await db.execute({ sql: "UPDATE call_notes SET notes = ? WHERE booking_id = 'bk1'", args: [JSON.stringify(notes)] });
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, created_at) VALUES ('call-1', 'bk1', 'scheduled', ?)", args: [at] });
    const said = { leads: { value: 720, quote: "60 a month", at: 40 }, sale: { value: 6000, quote: "six grand", at: 70 } };
    await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES ('call-1', 'booking', ?, ?, ?)", args: [JSON.stringify({ said }), at, at] });
    await db.execute({ sql: "INSERT INTO follow_ups (booking_id, status, created_at, updated_at) VALUES ('bk1', 'published', ?, ?)", args: [at, at] });
    for (let i = 0; i < 2; i++) await db.execute({ sql: "INSERT INTO follow_up_events (booking_id, kind, at) VALUES ('bk1', 'open', ?)", args: [at] });
  } finally {
    control.close();
  }
}

/** What the server does once the notes from typed words are written. */
export async function finishTypedNotes(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const notes = { summary: "Dana wants both crews full by spring.", goal: null, problems: [], agreed: [], nextSteps: [], openQuestions: [] };
    await (await control.openOrgDb(org.id)).execute({
      sql: "UPDATE call_notes SET status = 'ready', notes = ?, updated_at = ? WHERE booking_id = 'bk1'",
      args: [JSON.stringify(notes), new Date().toISOString()],
    });
  } finally {
    control.close();
  }
}

/** Notes the server's after-call workflow wrote for bk1's call, and the notice it sent every member. `recorded`: Recall still has the call. */
export async function seedCallNotes(company: string, reviewStatus: "ready" | "failed" = "ready", recorded = false, nextStep = true) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const at = new Date().toISOString();
    const notes = {
      summary: "Dana runs Ridge Roofing with two crews. Calls go to voicemail while the crews are on roofs.",
      goal: "Book more roofing jobs without hiring another office person.",
      problems: ["Half the calls go to voicemail during jobs."],
      agreed: ["We send a plan with prices."],
      nextSteps: [{ step: "Send the follow-up page with prices", owner: "rep", when: "today" }],
      openQuestions: ["How many calls a week come in after hours?"],
      decider: "business partner",
      booked: "A neighbor told me you fixed this for them.",
      afterYes: [{ step: "contract review", who: "their lawyer", quote: "our lawyer reads the contract first" }],
      example: "Last Tuesday a lady rang about a leak, and when we called at six she had booked someone else.",
      tried: "We paid an answering service, and they got the addresses wrong.",
    };
    const ask = (lever: string, question: string, rep?: string, owner?: string) => ({ lever, question, found: rep ? { rep, owner } : null });
    const review = {
      repPercent: 41,
      problems: [
        { ...ask("conv", "When you are on a roof and the phone rings, what happens to that call?", "What happens when the phone rings and you are on a roof?", "Half of them go to voicemail, and most never call back."), text: "Calls during jobs may go to voicemail." },
        { ...ask("sale", "What does a customer see when you send a quote?"), text: "Quotes may go out as one price with no choices." },
      ],
      numbers: [
        ask("leads", "About how many enquiries do you get in a month?", "How many calls do you get in a month?", "Eighty or so in the busy season."),
        ask("conv", "Out of ten enquiries, how many become customers?", "And how many of those turn into jobs?", "Maybe three in ten."),
        ask("tx", "How many times does a customer buy from you in a year?"),
        ask("sale", "What does a typical sale come to?", "What does a roof usually come to?", "Around twelve thousand."),
        ask("margin", "Out of every $100 from a sale, how much is left after the labor and materials for that job?"),
      ],
      example: { rep: "When was the last time that happened?", owner: "Last Tuesday. A lady rang about a leak, and when we called at six she had booked someone else." },
      nextStep: nextStep ? { rep: "Can I walk you through the plan on Thursday?", owner: "Thursday at two is good." } : null,
      pushbacks: [{ kind: "decider", line: 1, owner: "I would have to ask my brother, he owns half of it.", rep: null }],
    };
    const lines = [
      { speaker: "Rep", rep: true, text: "How many calls do you get in a month?", at: 4 },
      { speaker: "Dana Ortiz", rep: false, text: "Eighty or so in the busy season.", at: 6 },
    ];
    await db.execute({
      sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, follow_up, crm, created_at, updated_at, review_status, review, reviewed_at, recording_id, lines) VALUES ('call-1', 'booking', 'bk1', 'bot-1', 'ready', ?, 'drafted', 'written', ?, ?, ?, ?, ?, ?, ?)",
      args: [JSON.stringify(notes), at, at, reviewStatus, reviewStatus === "ready" ? JSON.stringify(review) : null, at, recorded ? "rec-1" : null, recorded ? JSON.stringify(lines) : null],
    });
    await db.execute({
      sql: "INSERT INTO notices (id, user_id, kind, text, link, created_at) VALUES ('n1', NULL, 'notes_ready', 'Notes from your call are ready, with a follow-up page draft and a note in your CRM.', '/app/report/bk1', ?)",
      args: [at],
    });
  } finally {
    control.close();
  }
}

/** The live call the notes come from, with how the plan sounded before the price. */
export async function seedPlanHeard(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const db = await control.openOrgDb((await control.listOrgs()).find((o) => o.name === company)!.id);
    const at = new Date().toISOString();
    const heard = { rating: { score: 7, quote: "Probably a seven", at: 900 }, missing: { quote: "I want to know the crews will use it", at: 910 } };
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, created_at) VALUES ('call-1', 'bk1', 'scheduled', ?)", args: [at] });
    await db.execute({ sql: "INSERT INTO live_calls (id, source, state, created_at, updated_at) VALUES ('call-1', 'booking', ?, ?, ?)", args: [JSON.stringify(heard), at, at] });
  } finally {
    control.close();
  }
}

/** Four reviewed practice calls by the owner, and two by a teammate added here. */
export async function seedProgress(company: string, bookingId: string | null = null) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  const raw = createClient({ url: `file:${join(data, "control.db")}`, timeout: 5_000 });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const owner = String((await raw.execute({ sql: "SELECT user_id FROM org_members WHERE org_id = ?", args: [org.id] })).rows[0]!.user_id);
    const mate = `mate-${org.id}`;
    const at = new Date().toISOString();
    await raw.execute({ sql: "INSERT INTO auth_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, 'Sam Rivera', ?, 1, ?, ?)", args: [mate, `${mate}@agency.example`, at, at] });
    await raw.execute({ sql: "INSERT INTO org_members (org_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)", args: [org.id, mate, at] });
    const db = await control.openOrgDb(org.id);
    const quote = { rep: "How many?", owner: "Sixty." };
    const calls: [string, string[], boolean][] = [
      [owner, ["leads", "conv", "sale"], true],
      [owner, ["leads", "conv", "tx", "sale"], true],
      [owner, ["leads", "tx", "sale"], false],
      [owner, ["leads", "margin"], true],
      [mate, ["leads"], false],
      [mate, ["leads", "sale"], true],
    ];
    for (const [i, [userId, found, rest]] of calls.entries()) {
      const review = {
        repPercent: 50,
        numbers: ["leads", "conv", "tx", "sale", "margin"].map((lever) => ({ lever, question: "Ask?", found: found.includes(lever) ? quote : null })),
        problem: { lever: "conv", text: "Calls are missed.", question: "Ask?", found: rest ? quote : null },
        nextStep: rest ? quote : null,
      };
      const started = new Date(Date.now() - (i + 1) * 60 * 60 * 1000).toISOString();
      await db.execute({
        sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, seconds, created_at, started_at, review_status, review, reviewed_at) VALUES (?, ?, ?, 'done', ?, 300, ?, ?, 'ready', ?, ?)",
        args: [`pp-${i}`, bookingId, userId, JSON.stringify({ name: "Robin Example", industry: "Dental", manner: "busy" }), started, started, JSON.stringify(review), started],
      });
    }
  } finally {
    raw.close();
    control.close();
  }
}

/** The last invite email sent to this address, from the test mailbox file. */
export async function inviteFor(email: string): Promise<{ subject: string; text: string }> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    let text = "";
    try {
      text = readFileSync(process.env.PREPWON_TEST_MAILBOX!, "utf8");
    } catch {}
    const mail = text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as { email: string; subject?: string; text?: string }).filter((m) => m.email === email && m.subject).at(-1);
    if (mail) return { subject: mail.subject!, text: mail.text ?? "" };
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No invite for ${email}`);
}

/**
 * Four calls for the Calls page: one upcoming with a name, one upcoming whose
 * guest name is the half of their email (on the signed-in owner's calendar),
 * one past and one cancelled.
 */
export async function seedCallsList(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  const raw = createClient({ url: `file:${join(data, "control.db")}`, timeout: 5_000 });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const owner = String((await raw.execute({ sql: "SELECT user_id FROM org_members WHERE org_id = ?", args: [org.id] })).rows[0]!.user_id);
    const db = await control.openOrgDb(org.id);
    const at = new Date().toISOString();
    const inHours = (h: number) => new Date(Date.now() + h * 60 * 60 * 1000).toISOString();
    const bookings = [
      ["cl1", "Dana Ortiz", "dana@ridgeroofing.example", "https://ridgeroofing.example", inHours(24), null],
      ["cl2", "john.smith", "john.smith@acmeplumbing.example", "https://acmeplumbing.example", inHours(48), null],
      ["cl3", "Lee Park", "lee@parkdental.example", "https://parkdental.example", inHours(-72), null],
      ["cl4", "Sam Reyes", "sam@reyeshvac.example", "https://reyeshvac.example", inHours(30), at],
    ] as const;
    for (const [id, name, email, website, startsAt, cancelledAt] of bookings)
      await db.execute({
        sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, starts_at, cancelled_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        args: [id, at, JSON.stringify({ prospectName: name, prospectEmail: email, website }), email, website, startsAt, cancelledAt],
      });
    await db.execute({
      sql: "INSERT INTO calendars (id, user_id, platform, email, status, created_at, updated_at) VALUES ('cal-own', ?, 'google_calendar', 'owner@agency.example', 'connected', ?, ?)",
      args: [owner, at, at],
    });
    await db.execute({
      sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, booking_id, created_at, updated_at) VALUES ('kb-own', 'ev-own', 'cal-own', 'scheduled', 'cl2', ?, ?)",
      args: [at, at],
    });
  } finally {
    raw.close();
    control.close();
  }
}

/** `seedPastCall`'s call as recorded on its owner's computer. */
export async function seedComputerRecording(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  const raw = createClient({ url: `file:${join(data, "control.db")}`, timeout: 5_000 });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const owner = String((await raw.execute({ sql: "SELECT user_id FROM org_members WHERE org_id = ?", args: [org.id] })).rows[0]!.user_id);
    const db = await control.openOrgDb(org.id);
    await db.execute({ sql: "INSERT INTO desktop_recordings (id, booking_id, user_id, status, created_at, started_at) SELECT 'rec1', id, ?, 'noted', starts_at, starts_at FROM bookings WHERE id = 'bk1'", args: [owner] });
  } finally {
    raw.close();
    control.close();
  }
}

/** What the server does when a recording moves: the notes go to the other call and are written again. */
export async function stubMoveRecording(orgId: string, from: string, to: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const db = await control.openOrgDb(orgId);
    await db.execute({ sql: "UPDATE desktop_recordings SET booking_id = ? WHERE booking_id = ?", args: [to, from] });
    await db.execute({ sql: "UPDATE call_notes SET booking_id = ?, status = 'writing', notes = NULL, review_status = NULL WHERE booking_id = ?", args: [to, from] });
  } finally {
    control.close();
  }
}

/** `count` more upcoming calls, after `seedCallsList`'s, named Prospect 1, 2 and so on. */
export async function seedManyCalls(company: string, count: number) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    for (let i = 1; i <= count; i++)
      await db.execute({
        sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at) VALUES (?, ?, ?, ?, '', 'https://meet.google.com/abc-defg-hij', ?)",
        args: [`many${i}`, new Date().toISOString(), JSON.stringify({ prospectName: `Prospect ${i}` }), `owner@prospect${i}.example`, new Date(Date.now() + (72 + i) * 3_600_000).toISOString()],
      });
  } finally {
    control.close();
  }
}

/** `count` upcoming calls after `seedBooking`'s, each with a finished report, and one more still being researched. */
export async function seedProspects(company: string, count: number) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const at = new Date().toISOString();
    const report = JSON.parse(String((await db.execute("SELECT content FROM reports WHERE booking_id = 'bk1'")).rows[0]!.content));
    for (let i = 1; i <= count + 1; i++) {
      const name = `Prospect ${i}`;
      await db.execute({
        sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, starts_at) VALUES (?, ?, ?, ?, '', ?)",
        args: [`pr${i}`, at, JSON.stringify({ prospectName: name }), `owner@prospect${i}.example`, new Date(Date.now() + (24 + i) * 3_600_000).toISOString()],
      });
      const done = i <= count;
      const content = { ...report, prospect: { ...report.prospect, name }, company: { ...report.company, name: `${name} Dental Care` }, industry: "Dental" };
      await db.execute({
        sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        args: [`rep-pr${i}`, `pr${i}`, done ? "ready" : "researching", done ? JSON.stringify(content) : null, at, at],
      });
    }
  } finally {
    control.close();
  }
}

/** `count` more cancelled calls. */
export async function seedCancelledCalls(company: string, count: number) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const db = await control.openOrgDb((await control.listOrgs()).find((o) => o.name === company)!.id);
    for (let i = 1; i <= count; i++)
      await db.execute({
        sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, starts_at, cancelled_at) VALUES (?, 'x', ?, ?, ?, 'x')",
        args: [`off${i}`, JSON.stringify({ prospectName: `Cancelled ${i}` }), `owner@off${i}.example`, new Date(Date.now() - i * 86_400_000).toISOString()],
      });
  } finally {
    control.close();
  }
}

/** Bots for `seedCallsList`'s calls: `cl1` has a link and no bot, `cl2` has neither, `cl3` is over and had one. */
export async function seedCallBots(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    await db.execute("UPDATE bookings SET meeting_url = 'https://meet.google.com/abc-defg-hij' WHERE id IN ('cl1', 'cl3')");
    for (const [id, status] of [["cl1", "no_bot"], ["cl2", "failed"], ["cl3", "scheduled"]] as const)
      await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, created_at) VALUES (?, ?, ?, ?)", args: [`call-${id}`, id, status, new Date().toISOString()] });
  } finally {
    control.close();
  }
}

/** Everything a card can show, on `seedCallsList`'s calls: a report, practice and CRM on `cl1`; notes, a won deal and an accepted follow-up on `cl3`. */
export async function seedCallFacts(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const at = new Date().toISOString();
    const report = (name: string, industry: string) =>
      JSON.stringify({
        version: 1,
        prospect: { name, email: "", website: "" },
        company: { name, domain: null, description: `${name} is a family business with two crews, open six days a week and booking most of its work by phone.` },
        industry,
        facts: [],
        notFound: [],
        questions: [
          { from: "usual", ask: "Who answers the phone when you are on a roof?", why: "Missed calls are common." },
          { from: "mix", ask: "How does your work split between repairs and new roofs?", why: "They price differently." },
        ],
        problems: [{ lever: "sale", problem: "Quotes may go out as one price with no choices.", quote: "Free quotes", source: "https://ridgeroofing.example", ask: "What does a quote look like?", basis: "business" }, { lever: "conv", problem: "Calls during jobs may go to voicemail.", quote: "Leave a message", source: "https://ridgeroofing.example", ask: "What happens to that call?", basis: "business" }],
        focus: { lever: "conv", name: "Conversion", gain: 41600, playbook: industry, source: "Usual figures" },
        fixes: [],
        numbersToAsk: [],
        notes: [],
      });
    for (const [id, name, industry] of [["cl1", "Ridge Roofing Co", "Roofing"], ["cl3", "Park Dental", "Dental"]] as const) {
      await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES (?, ?, 'ready', ?, ?, ?)", args: [`rep-${id}`, id, report(name, industry), at, at] });
      await db.execute({ sql: "INSERT INTO crm_syncs (booking_id, status, created_at, updated_at) VALUES (?, 'done', ?, ?)", args: [id, at, at] });
    }
    for (const id of ["p1", "p2"])
      await db.execute({
        sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, seconds, created_at, started_at) VALUES (?, 'cl1', 'rep', 'done', '{}', 300, ?, ?)",
        args: [id, at, at],
      });
    await db.execute({
      sql: "INSERT INTO deals (booking_id, stage, next_step, next_at, value, updated_by, created_at, updated_at) VALUES ('cl3', 'won', 'Kickoff', '2027-01-05', 4500, 'rep', ?, ?)",
      args: [at, at],
    });
    const notes = { summary: "Lee wants fewer no-shows.", goal: null, problems: [], agreed: [], nextSteps: [{ step: "Send the agreement", owner: "rep", when: null }], openQuestions: [] };
    await db.execute({
      sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, created_at, updated_at) VALUES ('cn3', 'booking', 'cl3', 'bot3', 'ready', ?, ?, ?)",
      args: [JSON.stringify(notes), at, at],
    });
    await db.execute({
      sql: "INSERT INTO follow_ups (booking_id, status, published_at, accepted_at, accepted_name, email_subject, created_at, updated_at) VALUES ('cl3', 'published', ?, ?, 'Lee Park', 'Your plan', ?, ?)",
      args: [at, at, at, at],
    });
    for (let i = 0; i < 3; i++) await db.execute({ sql: "INSERT INTO follow_up_events (booking_id, kind, at) VALUES ('cl3', 'open', ?)", args: [new Date(Date.now() - i * 3_600_000).toISOString()] });
  } finally {
    control.close();
  }
}

/** What the API server answers when a rep adds a bot, with the call's row written as it would. */
export async function stubAddBot(orgId: string, bookingId: string): Promise<[number, object]> {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const db = await control.openOrgDb(orgId);
    const booking = (await db.execute({ sql: "SELECT meeting_url, starts_at FROM bookings WHERE id = ?", args: [bookingId] })).rows[0];
    if (!booking) return [404, { error: "not_found" }];
    if (!booking.meeting_url) return [409, { error: "no_link", message: "This meeting has no Zoom, Google Meet or Teams link. Add one to it on your calendar." }];
    await db.execute({ sql: "UPDATE calls SET status = 'scheduled', join_at = ? WHERE booking_id = ?", args: [booking.starts_at!, bookingId] });
    return [200, { status: "scheduled", note: null }];
  } finally {
    control.close();
  }
}

/** Sets how a call is recorded in the org's database, as the API server does. */
export async function stubRecordBy(orgId: string, bookingId: string, by: "bot" | "computer" | "none"): Promise<[number, object]> {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const db = await control.openOrgDb(orgId);
    await db.execute({ sql: "UPDATE bookings SET record_by = ? WHERE id = ?", args: [by === "bot" ? null : by, bookingId] });
    if (by !== "bot") await db.execute({ sql: "UPDATE calls SET status = 'no_bot', join_at = NULL WHERE booking_id = ?", args: [bookingId] });
  } finally {
    control.close();
  }
  return by === "bot" ? stubAddBot(orgId, bookingId) : [200, { status: "no_bot", note: null }];
}

/** Hides or shows calls in the org's database, as the API server does. */
/** The API server's stand-in for naming a new prospect: the call then exists like a booked one. */
export async function stubNameRecording(orgId: string, name: string): Promise<string> {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const at = new Date().toISOString();
    await (await control.openOrgDb(orgId)).execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, starts_at, record_by) VALUES ('named', ?, ?, '', '', ?, 'computer')",
      args: [at, JSON.stringify({ prospectName: name }), at],
    });
  } finally {
    control.close();
  }
  return "named";
}

export async function stubRemoveCalls(orgId: string, { ids, notSales, undo }: { ids: string[]; notSales?: boolean; undo?: boolean }) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const db = await control.openOrgDb(orgId);
    for (const id of ids) await db.execute({ sql: "UPDATE bookings SET hidden = ? WHERE id = ?", args: [undo ? null : notSales ? "not_sales" : "removed", id] });
  } finally {
    control.close();
  }
}

/** A second member of the company, with the upcoming call `cl1` on their calendar. */
export async function seedTeammateCall(company: string, name: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  const raw = createClient({ url: `file:${join(data, "control.db")}`, timeout: 5_000 });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const at = new Date().toISOString();
    const id = `mate-${org.id}`;
    await raw.execute({
      sql: "INSERT INTO auth_user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)",
      args: [id, name, `${id}@agency.example`, at, at],
    });
    await raw.execute({ sql: "INSERT INTO org_members (org_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)", args: [org.id, id, at] });
    const db = await control.openOrgDb(org.id);
    await db.execute({
      sql: "INSERT INTO calendars (id, user_id, platform, email, status, created_at, updated_at) VALUES ('cal-mate', ?, 'google_calendar', ?, 'connected', ?, ?)",
      args: [id, `${id}@agency.example`, at, at],
    });
    await db.execute({
      sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, booking_id, created_at, updated_at) VALUES ('kb-mate', 'ev-mate', 'cal-mate', 'scheduled', 'cl1', ?, ?)",
      args: [at, at],
    });
  } finally {
    raw.close();
    control.close();
  }
}

/** Two calls live at once: a booking's bot (id `bookingCallId`) and a bot on a rep's calendar meeting. */
export async function seedLiveCalls(company: string, bookingCallId: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const at = new Date().toISOString();
    const startedAt = new Date(Date.now() - 12 * 60 * 1000).toISOString();
    const soon = new Date(Date.now() + 8 * 60 * 1000).toISOString();
    const payload = { prospectName: "Dana Ortiz", prospectEmail: "dana@ridgeroofing.example", website: "https://ridgeroofing.example" };
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at) VALUES ('bk-live', ?, ?, ?, ?, 'https://meet.google.com/abc-defg-hij', ?)",
      args: [at, JSON.stringify(payload), payload.prospectEmail, payload.website, startedAt],
    });
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, join_at, created_at) VALUES (?, 'bk-live', 'scheduled', ?, ?)", args: [bookingCallId, startedAt, at] });
    await db.execute({
      sql: "INSERT INTO calendars (id, user_id, platform, email, status, created_at, updated_at) VALUES ('cal-live', 'someone', 'google_calendar', 'sam@agency.example', 'connected', ?, ?)",
      args: [at, at],
    });
    await db.execute({
      sql: "INSERT INTO calendar_bots (id, event_id, calendar_id, status, meeting_url, starts_at, created_at, updated_at) VALUES ('kb-live', 'ev-live', 'cal-live', 'scheduled', 'https://zoom.us/j/123', ?, ?, ?)",
      args: [soon, at, at],
    });
  } finally {
    control.close();
  }
}

/** A booking two hours out with a finished report and its scheduled call (id `callId`), as the server's booking workflow writes them. */
export async function seedBooking(company: string, callId = "c1") {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const startsAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const payload = { prospectName: "Dana Ortiz", prospectEmail: "dana@ridgeroofing.example", website: "https://ridgeroofing.example", meetingUrl: "https://meet.google.com/abc-defg-hij", startAt: startsAt };
    await db.execute({
      sql: "INSERT INTO bookings (id, created_at, payload, prospect_email, prospect_website, meeting_url, starts_at) VALUES ('bk1', ?, ?, ?, ?, ?, ?)",
      args: [startsAt, JSON.stringify(payload), payload.prospectEmail, payload.website, payload.meetingUrl, startsAt],
    });
    const report = {
      version: 1,
      prospect: { name: "Dana Ortiz", email: "dana@ridgeroofing.example", website: "https://ridgeroofing.example" },
      company: { name: "Ridge Roofing Co", domain: "ridgeroofing.example", description: "A family roofing crew serving the county since 2009." },
      industry: "Roofing",
      facts: [{ field: "booking_tool", label: "Booking Tool", value: "Contact form only", source: "https://ridgeroofing.example/contact", quote: "Leave a message" }],
      notFound: ["Team Size"],
      problems: [
        { lever: "conv", problem: "Calls during jobs may go to voicemail.", quote: "Leave a message and we will call you back", source: "https://ridgeroofing.example/contact", ask: "When you are on a roof and the phone rings, what happens to that call?", basis: "business" },
      ],
      focus: { lever: "conv", name: "Conversion", gain: 41600, playbook: "Roofing", source: "Usual figures" },
      fixes: [{ id: "sv1", name: "Missed-Call Text Back", lever: "conv", price: 1500 }],
      numbersToAsk: [
        { lever: "leads", name: "Leads", question: "About how many enquiries do you get in a month?" },
        { lever: "sale", name: "Average Sale", question: "What does a typical sale come to?" },
      ],
      notes: [],
    };
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'bk1', 'ready', ?, ?, ?)", args: [JSON.stringify(report), startsAt, startsAt] });
    await db.execute({ sql: "INSERT INTO calls (id, booking_id, status, join_at, created_at) VALUES (?, 'bk1', 'scheduled', ?, ?)", args: [callId, startsAt, startsAt] });
  } finally {
    control.close();
  }
}

/** Moves bk1's meeting to start `minutes` from now (negative: already started), as time passing would. */
export async function moveCall(company: string, minutes: number) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const at = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    await db.execute({ sql: "UPDATE bookings SET starts_at = ? WHERE id = 'bk1'", args: [at] });
    await db.execute({ sql: "UPDATE calls SET join_at = ? WHERE booking_id = 'bk1'", args: [at] });
  } finally {
    control.close();
  }
}

/** Practice calls the owner made for bk1, or with no booking from the dental industry: one reviewed, one whose review failed, one too short, one where the rep was not heard. */
export async function seedPracticeCalls(company: string, bookingId: string | null = "bk1") {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  const raw = createClient({ url: `file:${join(data, "control.db")}`, timeout: 5_000 });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const userId = String((await raw.execute({ sql: "SELECT user_id FROM org_members WHERE org_id = ?", args: [org.id] })).rows[0]!.user_id);
    const db = await control.openOrgDb(org.id);
    const miss = (lever: string, question: string) => ({ lever, question, found: null });
    const review = {
      repPercent: 58,
      numbers: [
        { lever: "leads", question: "About how many enquiries do you get in a month?", found: { rep: "How many calls come in each month?", owner: "About sixty, give or take." } },
        miss("conv", "Out of ten enquiries, how many become customers?"),
        miss("tx", "How many times does a customer buy from you in a year?"),
        miss("sale", "What does a typical sale come to?"),
        miss("margin", "Out of every $100 from a sale, how much is left after the labor and materials for that job?"),
      ],
      problem: { lever: "conv", text: "Calls during jobs may go to voicemail.", question: "When you are on a roof and the phone rings, what happens to that call?", found: null },
      nextStep: { rep: "Shall I call you Friday at ten?", owner: "Friday at ten works." },
      pushbacks: [{ kind: "email", line: 3, owner: "Can you just send me an email?", rep: "What should it cover?" }],
    };
    const said = (rep: boolean, text: string, at: number) => ({ speaker: rep ? "You" : "Robin Example", text, at, rep });
    const transcript = JSON.stringify([
      said(false, "Hello, Robin Example speaking.", 1),
      said(true, "Thanks for taking my call.", 4),
      said(true, "How many calls come in each month?", 65),
      said(false, "About sixty, give or take.", 69),
      said(true, "Shall I call you Friday at ten?", 340),
      said(false, "Friday at ten works.", 344),
    ]);
    const calls = [
      ["pc-ready", 372, "ready", JSON.stringify(review), "recording"],
      ["pc-failed", 240, "failed", null, "recording"],
      ["pc-short", 21, "short", null, null],
      ["pc-unheard", 182, "short", null, null],
    ] as const;
    for (const [i, [id, seconds, status, content, sound]] of calls.entries()) {
      const at = new Date(Date.now() - (i + 1) * 60 * 60 * 1000).toISOString();
      await db.execute({
        sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, transcript, seconds, created_at, started_at, ended_at, review_status, review, reviewed_at, audio_status) VALUES (?, ?, ?, 'done', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        args: [id, bookingId, userId, bookingId ? "{}" : JSON.stringify({ name: "Robin Example", industry: "Dental", manner: "burned" }), transcript, seconds, at, at, at, status, content, at, sound],
      });
    }
  } finally {
    raw.close();
    control.close();
  }
}

/** A calendar the company has connected, as the server's calendar sign-in writes it. */
export async function seedCalendar(company: string) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    const at = new Date().toISOString();
    await db.execute({
      sql: "INSERT INTO calendars (id, user_id, platform, email, status, created_at, updated_at) VALUES ('cal-1', 'rep', 'google_calendar', 'rep@agency.example', 'connected', ?, ?)",
      args: [at, at],
    });
  } finally {
    control.close();
  }
}

/** Notices for the whole company, one a minute, the first the newest. */
export async function seedNotices(company: string, count: number) {
  const data = process.env.PREPWON_E2E_DATA!;
  const control = openControlDb({ url: `file:${join(data, "control.db")}`, dataDir: join(data, "orgs") });
  try {
    const org = (await control.listOrgs()).find((o) => o.name === company)!;
    const db = await control.openOrgDb(org.id);
    for (let i = 1; i <= count; i++) {
      await db.execute({
        sql: "INSERT INTO notices (id, user_id, kind, text, link, created_at) VALUES (?, NULL, 'page_opened', ?, '/app/report/bk1', ?)",
        args: [`seen-${i}`, `Prospect ${i} opened their follow-up page.`, new Date(Date.now() - i * 60_000).toISOString()],
      });
    }
  } finally {
    control.close();
  }
}

/** Presses one of a card's actions: its own button, or behind the card's More. */
export async function cardAction(page: Page, card: "The Follow-Up Page" | "The Audit", name: string) {
  const [direct, more] = [page.getByRole("button", { name, exact: true }), page.getByRole("button", { name: `More For ${card}` })];
  await expect(direct.or(more).first()).toBeVisible();
  if (await direct.count()) return direct.click();
  await more.click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

/** Where a card's action goes, when it is a link behind the card's More. */
export async function cardLink(page: Page, card: "The Follow-Up Page" | "The Audit", name: string) {
  await page.getByRole("button", { name: `More For ${card}` }).click();
  const href = await page.getByRole("menuitem", { name, exact: true }).getAttribute("href");
  await page.keyboard.press("Escape");
  return href!;
}
