import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A temporary folder, removed at the end of the run (temp-folder.ts in packages/db/test). */
export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "prepwon-web-"));
}
