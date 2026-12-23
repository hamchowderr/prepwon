import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { openControlDb } from "@prepwon/db";
import type { Page } from "@playwright/test";

export const base = () => process.env.BASE_URL!;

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
  await page.getByRole("button", { name: "Continue to Prepwon" }).click();
  await page.waitForURL(`${base()}/app`);
}

/** A past booking with a finished report and two priced services, as the server's booking workflow writes them. */
export async function seedPastCall(company: string) {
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
      fixes: [],
      numbersToAsk: [],
      notes: [],
    };
    for (const [id, name, price] of [["sv1", "Missed-Call Text Back", 1500], ["sv2", "Review Requests", 900], ["sv3", "Online Booking", null]] as const)
      await db.execute({ sql: "INSERT INTO services (id, name, lever, does, price, created_at, updated_at) VALUES (?, ?, 'conv', 'Does it.', ?, ?, ?)", args: [id, name, price, startsAt, startsAt] });
    await db.execute({ sql: "INSERT INTO reports (id, booking_id, status, content, created_at, updated_at) VALUES ('r1', 'bk1', 'ready', ?, ?, ?)", args: [JSON.stringify(report), startsAt, startsAt] });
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

/** Notes the server's after-call workflow wrote for bk1's call, and the notice it sent every member. */
export async function seedCallNotes(company: string) {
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
    };
    await db.execute({
      sql: "INSERT INTO call_notes (id, source, booking_id, bot_id, status, notes, follow_up, crm, created_at, updated_at) VALUES ('call-1', 'booking', 'bk1', 'bot-1', 'ready', ?, 'drafted', 'written', ?, ?)",
      args: [JSON.stringify(notes), at, at],
    });
    await db.execute({
      sql: "INSERT INTO notices (id, user_id, kind, text, link, created_at) VALUES ('n1', NULL, 'notes_ready', 'Notes from your call are ready, with a follow-up page draft and a note in your CRM.', '/app/report/bk1', ?)",
      args: [at],
    });
  } finally {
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
      numbersToAsk: [{ lever: "leads", name: "Leads", question: "About how many enquiries do you get in a month?" }],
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

/** Practice calls the owner made for bk1: one reviewed, one whose review failed, one too short. */
export async function seedPracticeCalls(company: string) {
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
    };
    const calls = [
      ["pc-ready", 372, "ready", JSON.stringify(review)],
      ["pc-failed", 240, "failed", null],
      ["pc-short", 21, "short", null],
    ] as const;
    for (const [i, [id, seconds, status, content]] of calls.entries()) {
      const at = new Date(Date.now() - (i + 1) * 60 * 60 * 1000).toISOString();
      await db.execute({
        sql: "INSERT INTO practice_calls (id, booking_id, user_id, status, owner, transcript, seconds, created_at, started_at, ended_at, review_status, review, reviewed_at) VALUES (?, 'bk1', ?, 'done', '{}', '[]', ?, ?, ?, ?, ?, ?, ?)",
        args: [id, userId, seconds, at, at, at, status, content, at],
      });
    }
  } finally {
    raw.close();
    control.close();
  }
}
