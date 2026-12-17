import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ToSendClient } from "@prepwon/auth";

type SendEmailParams = Parameters<ToSendClient["send"]>[0];
import { mailerFromEnv } from "@/lib/server/mailer";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tempFile = () => {
  const dir = mkdtempSync(join(tmpdir(), "prepwon-mail-"));
  dirs.push(dir);
  return join(dir, "mailbox.jsonl");
};

/** A toSend client that records what it was asked to send. */
function fakeToSend() {
  const sent: SendEmailParams[] = [];
  return { sent, client: () => ({ send: async (p: SendEmailParams) => (sent.push(p), { message_id: "m1" }) }) };
}

const TOSEND = { TOSEND_API_KEY: "tsend_test", MAIL_FROM: "Prepwon <signin@example.com>" };

describe("mailerFromEnv", () => {
  it("sends through toSend when TOSEND_API_KEY is set", async () => {
    const t = fakeToSend();
    const send = mailerFromEnv({ NODE_ENV: "production", ...TOSEND }, "https://app.example.com", { client: t.client });
    await send("rep@example.com", "111222");
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]).toMatchObject({
      from: { name: "Prepwon", email: "signin@example.com" },
      to: [{ email: "rep@example.com" }],
      subject: "111222 is your Prepwon sign-in code",
    });
  });

  it("logs the code in development when no mail is set up", async () => {
    const lines: string[] = [];
    const send = mailerFromEnv({ NODE_ENV: "development" }, "http://localhost:3000", { log: (l) => lines.push(l) });
    await send("rep@example.com", "333444");
    expect(lines).toEqual(["[sign-in] code for rep@example.com: 333444"]);
  });

  it("refuses to start in production with no way to send email", () => {
    expect(() => mailerFromEnv({ NODE_ENV: "production" }, "https://app.example.com")).toThrow(/TOSEND_API_KEY/);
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
    ).toThrow(/TOSEND_API_KEY/);
  });

  it("prefers toSend over the test mailbox", async () => {
    const t = fakeToSend();
    const file = tempFile();
    const send = mailerFromEnv({ NODE_ENV: "test", PREPWON_TEST_MAILBOX: file, ...TOSEND }, "http://localhost:3000", { client: t.client });
    await send("rep@example.com", "999000");
    expect(t.sent).toHaveLength(1);
  });
});
