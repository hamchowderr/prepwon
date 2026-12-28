/**
 * Reads a contacts file in the browser: a CSV from Google, Outlook or LinkedIn, or a vCard (.vcf) from a phone or iCloud.
 * Only names, emails, phones and LinkedIn addresses leave the file; notes, photos and the rest stay on the person's computer.
 */
import { type FoundContact, mergeContacts } from "@prepwon/domain";
import Papa from "papaparse";
import VCard from "vcf";

/** What the server takes in one go. */
export const CONTACTS_AT_ONCE = 500;

const MAX_DETAILS = 20;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function linkedIn(text: string): string | null {
  try {
    const url = new URL(text.trim().replace(/^(http:\/\/)?(?=([\w-]+\.)?linkedin\.com\/)/i, "https://"));
    return url.protocol === "https:" && /(^|\.)linkedin\.com$/.test(url.hostname) && url.href.length <= 500 ? url.href : null;
  } catch {
    return null;
  }
}

/** A person worth keeping has a name or an email. */
function toContact(name: string, emails: string[], phones: string[], links: string[]): FoundContact | null {
  const tidy = (list: string[]) => [...new Set(list.map((v) => v.trim()).filter((v) => v && v.length <= 200))].slice(0, MAX_DETAILS);
  const contact = {
    name: name.replace(/\s+/g, " ").trim().slice(0, 200),
    emails: tidy(emails).filter((e) => EMAIL.test(e)),
    phones: tidy(phones).filter((p) => p.replace(/\D/g, "").length >= 6),
    link: links.map(linkedIn).find(Boolean) ?? null,
  };
  return contact.name || contact.emails.length ? contact : null;
}

const header = (cell: string) => cell.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const isEmail = (h: string) => /^(primary |work |home |other )?e ?mail( address)?( \d+)?( value| address)?$/.test(h);
const isPhone = (h: string) => /^((primary|work|home|other|mobile|business|cell|main) )*(phone|mobile|cell|telephone)( number)?( \d+)?( value)?$/.test(h);
const isName = (h: string) => ["name", "full name", "display name", "first name", "given name", "last name", "family name"].includes(h);

function readCsv(text: string): FoundContact[] {
  const { data } = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
  // LinkedIn puts notes above the header, so the header is the first line that names a name or an email.
  const top = data.slice(0, 20).findIndex((row) => row.length > 1 && row.map(header).some((h) => isName(h) || isEmail(h)));
  if (top < 0) return [];
  const columns = data[top]!.map(header);
  return data.slice(top + 1).flatMap((row) => {
    const cell = (...names: string[]) => names.map((n) => row[columns.indexOf(n)]?.trim()).find(Boolean) ?? "";
    // Google puts several values of one kind in a cell, with ":::" between them.
    const all = (is: (h: string) => boolean) => columns.flatMap((h, i) => (is(h) ? (row[i] ?? "").split(":::") : []));
    const parts = [cell("first name", "given name"), cell("middle name", "additional name"), cell("last name", "family name")].filter(Boolean).join(" ");
    return toContact(parts || cell("name", "full name", "display name"), all(isEmail), all(isPhone), row.filter((v) => /linkedin\.com\//i.test(v))) ?? [];
  });
}

/** Older phones write accents as "=C3=B6". */
function decoded(value: string, encoding: string | undefined): string {
  if (encoding?.toUpperCase() !== "QUOTED-PRINTABLE") return value;
  const bytes = value.replace(/%/g, "%25").replace(/=([0-9A-F]{2})/gi, "%$1");
  try {
    return decodeURIComponent(bytes);
  } catch {
    return value;
  }
}

function readVCards(text: string): FoundContact[] {
  // A long encoded line goes on after a "=" at its end.
  const whole = text.replace(/^[^\r\n:]*QUOTED-PRINTABLE[^\r\n:]*:.*(?:=\r?\n.*)+/gim, (line) => line.replace(/=\r?\n/g, ""));
  return (whole.match(/BEGIN:VCARD[\s\S]*?END:VCARD/gi) ?? []).flatMap((one) => {
    let card: VCard | undefined;
    try {
      card = VCard.parse(one)[0];
    } catch {
      return [];
    }
    const values = (key: string) => [card?.get(key) ?? []].flat().map((p) => decoded(p.valueOf(), p.encoding).replace(/\\([,;:\\])/g, "$1"));
    const [last = "", given = "", middle = ""] = (values("n")[0] ?? "").split(";");
    return toContact(values("fn")[0]?.trim() || [given, middle, last].filter(Boolean).join(" "), values("email"), values("tel").map((t) => t.replace(/^tel:/i, "")), values("url").concat(values("xSocialprofile"))) ?? [];
  });
}

/** Everyone in a contacts file, each once. Empty when the file holds no contacts Prepwon can read. */
export function readContactsFile(text: string): FoundContact[] {
  const body = text.replace(/^\uFEFF/, "");
  return mergeContacts([], /^\s*BEGIN:VCARD/i.test(body) ? readVCards(body) : readCsv(body)).add.map((c) => ({
    ...c,
    emails: c.emails.slice(0, MAX_DETAILS),
    phones: c.phones.slice(0, MAX_DETAILS),
  }));
}
