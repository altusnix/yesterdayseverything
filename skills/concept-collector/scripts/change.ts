import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validate } from "./validate.ts";

/** Tries a change on a copy first. The real data only changes if it causes no new problems. */
export function change<T>(data: string, edit: (dir: string) => T): T {
  const copy = mkdtempSync(join(tmpdir(), "concept-change-"));
  try {
    const before = new Set(validate(data).errors);
    cpSync(data, copy, { recursive: true });
    edit(copy);
    const fresh = validate(copy).errors.filter((error) => !before.has(error));
    if (fresh.length) throw new Error(`Nothing was saved:\n${fresh.join("\n")}`);
  } finally { rmSync(copy, { recursive: true, force: true }); }
  return edit(data);
}
