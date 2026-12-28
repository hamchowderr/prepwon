import { type AuditFinding, type AuditPage, NO_AUDIT_INPUTS } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { evenRows, fixCovers, fromAuditForm, readContacts, stageNote, toAuditForm } from "@/lib/audit";
import { loadAuditFee, saveAuditFee } from "@/lib/server/audit-fee";
import { loadOpening, saveOpening } from "@/lib/server/opening";
import { loadPastWork, savePastWork } from "@/lib/server/past-work";
import { loadKeeps, saveKeeps } from "@/lib/server/keeps";

const form = toAuditForm(NO_AUDIT_INPUTS);
const env = { PREPWON_API_URL: "http://api.test" };

describe("the audit form", () => {
  it("reads numbers as a rep types them, and gives the same form back", () => {
    const read = fromAuditForm({ ...form, from: "log", total: "1,200", missed: "14", rate: "25.5%", sale: "$12,000", quiet: "" });
    expect(read).toEqual({ inputs: { ...NO_AUDIT_INPUTS, phone: { from: "log", agreed: false, period: "week", total: 1200, missed: 14, slow: null }, rate: 0.255, sale: 12000 } });
    expect("inputs" in read && toAuditForm(read.inputs)).toMatchObject({ total: "1200", rate: "25.5", sale: "12000", slow: "" });
  });

  it("says in words what cannot be saved, and never drops a number quietly", () => {
    expect(fromAuditForm({ ...form, sale: "lots" })).toEqual({ problem: "Average Sale must be a number." });
    expect(fromAuditForm({ ...form, from: "log", missed: "2.5" })).toEqual({ problem: "Missed Calls must be a whole number." });
    expect(fromAuditForm({ ...form, from: "test", total: "5", missed: "3" })).toEqual({ problem: "A test counts only when the owner agreed to it on the call." });
  });
});

describe("the owner's contact list", () => {
  it("is counted from a CSV file, with commas and line breaks inside a cell", async () => {
    const csv = '\uFEFFName,Email,Tags,Notes\n"Ortiz, Dana",a@mail.example,"Lead, Trade Show","met\nat a show"\nSam,b@mail.example,Former Customer,\n,,,\n';
    const read = await readContacts(new File([csv], "contacts.csv"));
    expect(read).toMatchObject({ counts: { people: 2, stages: { interested: 1, active: 0, past: 1, unsorted: 0 } } });
    expect(JSON.stringify(read)).not.toMatch(/dana|ortiz|@/i);
  });

  it("says why a file cannot be counted", async () => {
    expect(await readContacts(new File(["x"], "contacts.xlsx"))).toEqual({ error: "Save the list as a CSV file first." });
    expect(await readContacts(new File([""], "contacts.csv"))).toEqual({ error: "There is nobody in that file." });
    expect(await readContacts(new File(["Company,City\nA,B"], "contacts.csv"))).toMatchObject({ error: expect.stringContaining("no email or phone column") });
  });
});

it("never says a stage nobody could check is fine", () => {
  expect(stageNote([])).toBe("Not Checked");
  expect(stageNote([{ leak: false, label: "ask" }, { leak: false, label: "confirmed" }])).toBe("A Question For You");
  expect(stageNote([{ leak: false, label: "confirmed" }])).toBe("No Leak Seen");
  expect(stageNote([{ leak: true, label: "assumed" }])).toBe("1 Leak To Look At");
});

it("says when the first fix covers its price, from the calls won back or from all its leak can cost", () => {
  const factor = (n: number) => ({ name: "", low: n, high: n, text: String(n), note: "", source: null });
  const calls: AuditPage["calls"] = { total: 64, missed: 9, period: "week", worth: { rate: factor(0.5), sale: factor(240) } };
  const leak = (id: string, low: number, high: number) => ({ id, leak: true, cost: { low, high, text: `$${low} to $${high}`, sum: "", factors: [] } }) as unknown as AuditFinding;
  const fix = (id: string, price: number | null, monthly: number | null) => ({ serviceId: "s", name: "", does: null, price, monthly, leak: { id, title: "" } });
  const findings = [leak("missed-calls", 4680, 4680), leak("slow-replies", 312, 1030)];
  // 3 a week is 13 a month: $1,560, less $150, is $325 a week.
  expect(fixCovers({ calls, findings, fix: fix("missed-calls", 1200, 150) }, 3)).toEqual({ lead: "At 3 missed calls won back a week, that work covers the monthly price and adds up to the one-time price", when: "in week 4", weeks: { first: 4, last: 4 } });
  expect(fixCovers({ calls, findings, fix: fix("slow-replies", 1200, null) }, 3)).toMatchObject({ when: "between week 6 and week 17" });
  expect(fixCovers({ calls, findings, fix: fix("slow-replies", 1200, 400) }, 3)).toMatchObject({ when: "in week 9 at the earliest", weeks: { first: 9, last: null } });
  expect(fixCovers({ calls, findings, fix: fix("slow-replies", 1200, 2000) }, 3)).toMatchObject({ when: "the monthly price", weeks: null });
  expect(fixCovers({ calls, findings, fix: fix("missed-calls", null, 150) }, 3)).toMatchObject({ when: "$1,560 a month", weeks: null });
  expect(fixCovers({ calls, findings: [], fix: fix("missed-calls", 1200, null) }, 3)).toBeNull();
});

it("fills every row of cards", () => {
  expect([0, 1, 2, 3, 4, 5, 7].map((n) => evenRows(n, 3))).toEqual([[], [6], [3, 3], [2, 2, 2], [3, 3, 3, 3], [2, 2, 2, 3, 3], [2, 2, 2, 3, 3, 3, 3]]);
  expect([1, 2, 3].map((n) => evenRows(n, 2))).toEqual([[6], [3, 3], [3, 3, 6]]);
});

describe("what the company sets for its pages", () => {
  const calls: [string, string | undefined, unknown][] = [];
  const answer = (status: number, body: unknown) => (async (url: string | URL | Request, init?: RequestInit) => (calls.push([String(url), init?.method, init?.body]), Response.json(body, { status }))) as typeof fetch;

  it("reads and saves the audit fee, with the server's own words when it refuses", async () => {
    expect(await loadAuditFee("o1", "c", env, answer(200, { fee: null }))).toEqual({ fee: null });
    expect(await loadAuditFee("o1", "c", env, answer(500, {}))).toBeNull();
    expect(await saveAuditFee("o1", "c", { amount: 500, days: 30 }, env, answer(200, { fee: { amount: 500, days: 30 } }))).toEqual({ ok: true, fee: { amount: 500, days: 30 } });
    expect(await saveAuditFee("o1", "c", null, env, answer(400, { message: "fee.days: Give whole days" }))).toEqual({ ok: false, error: "Give whole days" });
    expect(calls[2]).toEqual(["http://api.test/orgs/o1/company/audit-fee", "PUT", '{"fee":{"amount":500,"days":30}}']);
  });

  it("reads and saves what clients keep, and passes the server's words on", async () => {
    const none = { accounts: "", data: "", cancel: "", cover: "" };
    expect(await loadKeeps("o1", "c", {})).toBeNull();
    expect(await loadKeeps("o1", "c", env, answer(200, { answers: { data: "Ask us" } }))).toEqual({ data: "Ask us" });
    expect(await loadKeeps("o1", "c", env, answer(500, {}))).toBeNull();
    expect(await saveKeeps("o1", "c", { ...none, data: "Ask us" }, env, answer(200, { answers: { data: "Ask us" } }))).toEqual({ ok: true, answers: { data: "Ask us" } });
    expect(await saveKeeps("o1", "c", none, env, answer(400, { message: "answers.data: Keep each answer under 600 characters" }))).toEqual({ ok: false, error: "Keep each answer under 600 characters" });
  });

  it("reads and saves the opening lines, and passes the server's words on", async () => {
    const lines = { purpose: "", pen: "", booked: "Why now?" };
    expect(await loadOpening("o1", "c", {})).toBeNull();
    expect(await loadOpening("o1", "c", env, answer(200, { lines: { booked: "Why now?" } }))).toEqual({ booked: "Why now?" });
    expect(await loadOpening("o1", "c", env, answer(500, {}))).toBeNull();
    expect(await saveOpening("o1", "c", lines, env, answer(200, { lines: { booked: "Why now?" } }))).toEqual({ ok: true, lines: { booked: "Why now?" } });
    expect(await saveOpening("o1", "c", lines, env, answer(400, { message: "lines.pen: Keep each line under 300 characters" }))).toEqual({ ok: false, error: "Keep each line under 300 characters" });
  });

  it("reads and saves past work, and passes the server's words on", async () => {
    const work = [{ playbook: "dental", business: "A dentist", did: "Texts", result: "12 more visits", url: null }];
    expect(await loadPastWork("o1", "c", {})).toBeNull();
    expect(await loadPastWork("o1", "c", env, answer(200, { work }))).toEqual(work);
    expect(await loadPastWork("o1", "c", env, answer(500, {}))).toBeNull();
    expect(await savePastWork("o1", "c", work, env, answer(200, { work }))).toEqual({ ok: true, work });
    expect(await savePastWork("o1", "c", work, env, answer(400, { message: "work.0.playbook: Pick an industry" }))).toEqual({ ok: false, error: "Pick an industry" });
  });
});
