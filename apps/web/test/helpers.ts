import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A temporary folder, removed at the end of the run (packages/db/test/global-setup.ts). */
export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "prepwon-web-"));
}
