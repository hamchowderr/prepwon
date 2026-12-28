import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "vitest";

import { removeDir } from "../../../packages/db/test/remove-dir.ts";

/** A temporary folder, removed after the test. */
export function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "prepwon-web-"));
  afterEach(() => removeDir(dir));
  return dir;
}
