import { NO_AUDIT_INPUTS } from "@prepwon/domain";
import { describe, expect, it } from "vitest";
import { fromAuditForm, stageNote, toAuditForm } from "@/lib/audit";
import { loadAuditFee, saveAuditFee } from "@/lib/server/audit-fee";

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

it("never says a stage nobody could check is fine", () => {
  expect(stageNote([])).toBe("Not Checked");
  expect(stageNote([{ leak: false, label: "ask" }, { leak: false, label: "confirmed" }])).toBe("A Question For You");
  expect(stageNote([{ leak: false, label: "confirmed" }])).toBe("No Leak Seen");
  expect(stageNote([{ leak: true, label: "assumed" }])).toBe("1 Leak To Look At");
});

describe("the audit fee", () => {
  it("is read and saved for the org, with the server's own words when it refuses", async () => {
    const calls: [string, string | undefined, unknown][] = [];
    const answer = (status: number, body: unknown) => (async (url: string | URL | Request, init?: RequestInit) => (calls.push([String(url), init?.method, init?.body]), Response.json(body, { status }))) as typeof fetch;
    expect(await loadAuditFee("o1", "c", env, answer(200, { fee: null }))).toEqual({ fee: null });
    expect(await loadAuditFee("o1", "c", env, answer(500, {}))).toBeNull();
    expect(await saveAuditFee("o1", "c", { amount: 500, days: 30 }, env, answer(200, { fee: { amount: 500, days: 30 } }))).toEqual({ ok: true, fee: { amount: 500, days: 30 } });
    expect(await saveAuditFee("o1", "c", null, env, answer(400, { message: "fee.days: Give whole days" }))).toEqual({ ok: false, error: "Give whole days" });
    expect(calls[2]).toEqual(["http://api.test/orgs/o1/company/audit-fee", "PUT", '{"fee":{"amount":500,"days":30}}']);
  });
});
