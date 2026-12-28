"use server";

import { contactStore, foundContacts, MAX_CONTACTS } from "@prepwon/db";
import { type AboutWork, CLOSENESS, type Closeness, DRAFT_KINDS, type FoundContact } from "@prepwon/domain";
import { revalidatePath } from "next/cache";
import { services } from "@/lib/server/services";
import { requireOrg } from "@/lib/server/session";

/** The signed-in person's own contacts; a teammate's are never read or changed here. */
async function myContacts() {
  const { org, user } = await requireOrg();
  const { control } = await services();
  return contactStore(await control.openOrgDb(org.id), user.id);
}

const done = () => revalidatePath("/app/first-clients");
const closeness = (value: unknown): Closeness | null => CLOSENESS.find((c) => c === value) ?? null;

export type AddResult = { ok: true; added: number; already: number } | { ok: false; error: string };

/** Adds people the browser read from a contacts file, or one typed in with how close they are. */
export async function addContacts(found: FoundContact[], group: Closeness | null = null): Promise<AddResult> {
  const contacts = await myContacts();
  const input = foundContacts.safeParse(found);
  if (!input.success) return { ok: false, error: "Check the name and email." };
  const result = await contacts.add(input.data, closeness(group));
  if (!result) return { ok: false, error: `Your list holds up to ${MAX_CONTACTS.toLocaleString("en-US")} people.` };
  done();
  return { ok: true, ...result };
}

export async function sortContact(id: string, group: Closeness): Promise<void> {
  const to = closeness(group);
  if (!to) return;
  await (await myContacts()).sort(String(id), to);
  done();
}

export type Mark = "first" | "follow" | "replied" | "undo" | "remove";

/** What the person did themselves: wrote, followed up or got a reply. Nothing is sent from here. */
export async function markContact(id: string, mark: Mark): Promise<void> {
  const contacts = await myContacts();
  if (mark === "first" || mark === "follow") await contacts.wrote(String(id), mark);
  else if (mark === "replied" || mark === "undo" || mark === "remove") await contacts[mark](String(id));
  done();
}

export async function saveAbout(about: AboutWork): Promise<void> {
  const text = (value: unknown) => String(value ?? "").trim().slice(0, 500);
  await (await myContacts()).saveAbout({ what: text(about.what), why: text(about.why), who: text(about.who) });
  done();
}

export async function saveDraft(kind: string, text: string): Promise<void> {
  const of = DRAFT_KINDS.find((k) => k === kind);
  if (!of) return;
  await (await myContacts()).saveDraft(of, String(text).slice(0, 5_000));
  done();
}
