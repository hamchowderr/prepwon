import { foundContacts } from "@prepwon/db";
import { describe, expect, it } from "vitest";
import { readContactsFile } from "@/lib/contacts-file";

const names = (text: string) => readContactsFile(text).map((c) => c.name);

describe("a contacts file", () => {
  it("reads Google's CSV, with several emails in one person", () => {
    const csv = `First Name,Middle Name,Last Name,Organization Name,E-mail 1 - Label,E-mail 1 - Value,E-mail 2 - Label,E-mail 2 - Value,Phone 1 - Label,Phone 1 - Value,Notes
Dana,,Ortiz,Ridge Roofing,* Work,dana@ridge.example ::: d@home.example,Other,dana@other.example,Mobile,(555) 010-1234,"Met at
the fair"
,,,Front Desk,,,,,Work,555-010-9999,
,,,,,lee@park.example,,,,,`;
    expect(readContactsFile(csv)).toEqual([
      { name: "Dana Ortiz", emails: ["dana@ridge.example", "d@home.example", "dana@other.example"], phones: ["(555) 010-1234"], link: null },
      { name: "", emails: ["lee@park.example"], phones: [], link: null },
    ]);
  });

  it("reads Outlook's columns", () => {
    const csv = `"First Name","Last Name","Company","Business Phone","Mobile Phone","E-mail Address","E-mail 2 Address"\n"Sam","Reyes","Acme","555-010-1111","555-010-2222","sam@acme.example",""`;
    expect(readContactsFile(csv)).toEqual([{ name: "Sam Reyes", emails: ["sam@acme.example"], phones: ["555-010-1111", "555-010-2222"], link: null }]);
  });

  it("reads LinkedIn's connections, under the notes LinkedIn puts first", () => {
    const csv = `Notes:\n"When exporting your connection data, you may notice that some email addresses are missing."\n\nFirst Name,Last Name,URL,Email Address,Company,Position,Connected On\nAva,Lind,https://www.linkedin.com/in/ava-lind,,Lind Dental,Owner,02 Dec 2026`;
    expect(readContactsFile(csv)).toEqual([{ name: "Ava Lind", emails: [], phones: [], link: "https://www.linkedin.com/in/ava-lind" }]);
  });

  it("reads phone and iCloud cards, old and new, and skips a broken one", () => {
    const vcf = [
      "BEGIN:VCARD", "VERSION:3.0", "N:Ortiz;Dana;;;", "FN:Dana Ortiz", "item1.EMAIL;type=INTERNET;type=pref:dana@ridge.example", "TEL;type=CELL;type=VOICE:(555) 010-1234", "PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQ", " SkZJRg==", "END:VCARD",
      "BEGIN:VCARD", "nonsense", "END:VCARD",
      "BEGIN:VCARD", "VERSION:2.1", "N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=4D=C3=BCller;=4A=C3=B6rg;;;", "FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=4A=C3=B6rg=20=", "=4D=C3=BCller", "TEL;CELL:555-010-7777", "PHOTO;ENCODING=BASE64;JPEG:/9j/4AAQ", " SkZJRg==", "", "END:VCARD",
      "BEGIN:VCARD", "VERSION:4.0", "FN:Ava Lind", "TEL;VALUE=uri:tel:+1-555-010-3333", "END:VCARD", "",
    ].join("\r\n");
    expect(readContactsFile(vcf)).toEqual([
      { name: "Dana Ortiz", emails: ["dana@ridge.example"], phones: ["(555) 010-1234"], link: null },
      { name: "Jörg Müller", emails: [], phones: ["555-010-7777"], link: null },
      { name: "Ava Lind", emails: [], phones: ["+1-555-010-3333"], link: null },
    ]);
  });

  it("lists nobody twice", () => {
    const csv = `Name,Email,Phone\nDana Ortiz,dana@ridge.example,\nD. Ortiz,DANA@ridge.example,555-010-1234\nDana Ortiz,dana@home.example,\nLee Park,lee@park.example,`;
    expect(names(csv)).toEqual(["Dana Ortiz", "Lee Park"]);
  });

  it("finds nobody in a file that is not contacts", () => {
    for (const text of ["", "hello", "Date,Amount\n2026-12-01,40", "%PDF-1.7 \u0000\u0001"]) expect(readContactsFile(text)).toEqual([]);
  });

  it("keeps no other address as a LinkedIn profile, and gives the server only what it takes", () => {
    const found = readContactsFile(`Name,Website,Email\nDana Ortiz,https://evil.example/linkedin.com/in/x,not-an-email\nAva Lind,linkedin.com/in/ava,ava@lind.example`);
    expect(found.map((c) => c.link)).toEqual([null, "https://linkedin.com/in/ava"]);
    expect(found[0]!.emails).toEqual([]);
    expect(foundContacts.safeParse(found).success).toBe(true);
  });
});
