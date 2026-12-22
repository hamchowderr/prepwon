import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** The word the brand never uses for a user or rep, assembled so this file does not contain it. */
const BANNED = new RegExp(["sel", "ler"].join(""), "i");

/** A file path, not a URL path, so it also works on Windows. */
const SRC = join(import.meta.dirname, "../src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx|css)$/.test(entry.name) ? [path] : [];
  });
}

describe("site copy", () => {
  const files = sourceFiles(SRC);

  it("finds the source files", () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it.each(files.map((f) => [f.slice(SRC.length + 1), f]))("%s never uses the banned word for a user", (_name, file) => {
    expect(readFileSync(file, "utf8")).not.toMatch(BANNED);
  });
});

/** App screens and their samples call the pre-call document a report. */
const APP_SOURCES = [join(SRC, "app/app"), join(SRC, "components/app")].flatMap(sourceFiles).concat(join(SRC, "lib/sample.ts"));

/** Visible text: string literals and JSX text, without import paths or routes. */
function visibleText(source: string): string {
  return source
    .replace(/^import .*$/gm, "")
    .replace(/["'`]\/[^"'`]*["'`]/g, "");
}

describe("app copy", () => {
  it("finds the app screens", () => {
    expect(APP_SOURCES.length).toBeGreaterThan(10);
  });

  it.each(APP_SOURCES.map((f) => [f.slice(SRC.length + 1), f]))("%s says report, never brief", (_name, file) => {
    expect(visibleText(readFileSync(file, "utf8"))).not.toMatch(/\bbriefs?\b/i);
  });
});
