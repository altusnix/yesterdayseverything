import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// The skill stands on its own, so it has its own copies of a few small helpers in agents/shared.
export const REPO = join(import.meta.dirname, "../../..");
export const DEFAULT_DATA = join(REPO, "concept-data");

export const readJson = <T>(dir: string, file: string): T => JSON.parse(readFileSync(join(dir, file), "utf8")) as T;

/** Writes to a temporary file first, so a crash never leaves half a file. */
export function writeText(dir: string, file: string, text: string): void {
  const target = join(dir, file);
  writeFileSync(`${target}.tmp`, text);
  renameSync(`${target}.tmp`, target);
}
export const writeJson = (dir: string, file: string, value: unknown): void => writeText(dir, file, JSON.stringify(value, null, 2) + "\n");

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (char !== "\r") cell += char;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

const toCell = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
export const toCsvLine = (cells: readonly string[]): string => cells.map(toCell).join() + "\n";

export const slugify = (title: string): string =>
  title.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Today on this computer's calendar, as YYYY-MM-DD. */
export const today = (): string => new Date().toLocaleDateString("en-CA");

export function isDate(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
