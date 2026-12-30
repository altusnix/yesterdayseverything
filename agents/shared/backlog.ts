import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Status } from "./status.ts";

export interface BacklogRow {
  id: string;
  series: string;
  title: string;
  status: Status;
  notes: string;
}

const COLUMNS = ["id", "series", "title", "status", "notes"] as const;
const fileIn = (root: string) => join(root, "backlog/backlog.csv");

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

export function readBacklog(root: string): BacklogRow[] {
  const [header, ...rows] = parseCsv(readFileSync(fileIn(root), "utf8"));
  if (header?.join() !== COLUMNS.join()) throw new Error(`backlog.csv needs these columns: ${COLUMNS.join(", ")}`);
  return rows.map((cells, i) => {
    if (cells.length !== COLUMNS.length) throw new Error(`backlog.csv line ${i + 2} has ${cells.length} columns, not ${COLUMNS.length}`);
    return Object.fromEntries(COLUMNS.map((name, c) => [name, cells[c]])) as unknown as BacklogRow;
  });
}

export function setBacklogStatus(root: string, id: string, status: Status): void {
  const rows = readBacklog(root);
  const row = rows.find((r) => r.id === id);
  if (!row) throw new Error(`No episode ${id} in backlog.csv`);
  row.status = status;
  writeBacklog(root, rows);
}

/** Adds an episode at the end, with the next free number. Returns its id. */
export function addBacklogRow(root: string, row: Pick<BacklogRow, "series" | "title" | "notes">): string {
  const rows = readBacklog(root);
  const id = String(Math.max(0, ...rows.map((r) => Number(r.id))) + 1);
  writeBacklog(root, [...rows, { ...row, id, status: "idea" }]);
  return id;
}

function writeBacklog(root: string, rows: readonly BacklogRow[]): void {
  const lines = [COLUMNS.join(), ...rows.map((r) => COLUMNS.map((name) => toCell(r[name])).join())];
  writeFileSync(fileIn(root), lines.join("\n") + "\n");
}

export const slugify = (title: string): string =>
  title.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
