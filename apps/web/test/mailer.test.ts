import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { codeEmail, fluentCrmMailer, mailerFromEnv } from "@/lib/server/mailer";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tempFile = () => {
  const dir = mkdtempSync(join(tmpdir(), "prepwon-mail-"));
  dirs.push(dir);
  return join(dir, "mailbox.jsonl");
};

/** FluentCRM's REST answers at the fetch boundary; every call is recorded. */
function fakeHub() {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const impl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const path = url.pathname.replace("/wp-json/fluent-crm/v2", "");
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (method === "GET" && path === "/subscribers") return Response.json({ subscribers: { data: [] } });
    if (method === "POST" && path === "/subscribers") return Response.json({ contact: { id: 9 } });
    if (method === "POST" && path === "/subscribers/9/emails/send") return Response.json({ message: "sent" });
    return new Response("{}", { status: 404 });
  };
  return { impl, calls };
}

describe("codeEmail", () => {
  it("puts the code in the subject and the body", () => {
    const { subject, html } = codeEmail("123456");
    expect(subject).toBe("123456 is your Prepwon sign-in code");
    expect(html).toContain(">123456<");
  });
});

describe("fluentCrmMailer", () => {
  it("finds or adds the contact, then sends the code to that contact", async () => {
    const sent: unknown[] = [];
    const send = fluentCrmMailer({
      ensureContact: async (email) => (email === "rep@example.com" ? "5" : "x"),
      sendEmail: async (...args) => {
        sent.push(args);
      },
    });
    await send("rep@example.com", "654321");
    expect(sent).toEqual([["5", "654321 is your Prepwon sign-in code", codeEmail("654321").html]]);
  });
});

describe("mailerFromEnv", () => {
  it("sends through the FluentCRM hub when FLUENTCRM_AUTH is set", async () => {
    const hub = fakeHub();
    const send = mailerFromEnv(
      { NODE_ENV: "production", FLUENTCRM_AUTH: "user:app-pass", FLUENTCRM_URL: "https://hub.example.com" },
      "https://app.example.com",
      { fetch: hub.impl },
    );
    await send("New@Example.com", "111222");
    expect(hub.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      "GET /subscribers",
      "POST /subscribers",
      "POST /subscribers/9/emails/send",
    ]);
    expect(hub.calls[2]!.body).toMatchObject({ campaign: { email_subject: "111222 is your Prepwon sign-in code" } });
  });

  it("logs the code in development when no mail is set up", async () => {
    const lines: string[] = [];
    const send = mailerFromEnv({ NODE_ENV: "development" }, "http://localhost:3000", { log: (l) => lines.push(l) });
    await send("rep@example.com", "333444");
    expect(lines).toEqual(["[sign-in] code for rep@example.com: 333444"]);
  });

  it("refuses to start in production with no way to send email", () => {
    expect(() => mailerFromEnv({ NODE_ENV: "production" }, "https://app.example.com")).toThrow(/set FLUENTCRM_AUTH/);
  });

  it("appends codes to the test mailbox outside production", async () => {
    const file = tempFile();
    const send = mailerFromEnv({ NODE_ENV: "test", PREPWON_TEST_MAILBOX: file }, "https://app.example.com", { log: () => {} });
    await send("a@example.com", "000111");
    await send("b@example.com", "222333");
    const lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.map((l) => [l.email, l.code])).toEqual([
      ["a@example.com", "000111"],
      ["b@example.com", "222333"],
    ]);
  });

  it("honours the test mailbox in production only on a loopback address", async () => {
    const file = tempFile();
    const local = mailerFromEnv({ NODE_ENV: "production", PREPWON_TEST_MAILBOX: file }, "http://127.0.0.1:4100", { log: () => {} });
    await local("a@example.com", "123123");
    expect(readFileSync(file, "utf8")).toContain("123123");

    expect(() =>
      mailerFromEnv({ NODE_ENV: "production", PREPWON_TEST_MAILBOX: file }, "https://app.example.com"),
    ).toThrow(/set FLUENTCRM_AUTH/);
  });

  it("prefers FluentCRM over the test mailbox", async () => {
    const hub = fakeHub();
    const file = tempFile();
    const send = mailerFromEnv(
      { NODE_ENV: "test", FLUENTCRM_AUTH: "user:pass", PREPWON_TEST_MAILBOX: file },
      "http://localhost:3000",
      { fetch: hub.impl },
    );
    await send("rep@example.com", "999000");
    expect(hub.calls).toHaveLength(3);
    expect(hub.calls[0]!.path).toBe("/subscribers");
  });
});
