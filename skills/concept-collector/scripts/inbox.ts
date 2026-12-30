import { readFileSync } from "node:fs";
import { join } from "node:path";
import { today, writeText } from "./store.ts";

export interface Note { /** The line it starts on, counted from 1. */ line: number; last: number; text: string }
const DONE = "> Handled";

/** The notes under the line in inbox.md that haven't been handled. A blank line starts a new note. */
export function inbox(data: string): Note[] {
  const lines = readFileSync(join(data, "inbox.md"), "utf8").split("\n");
  const notes: (Note & { done: boolean })[] = [];
  let open: (typeof notes)[number] | null = null;
  for (let i = lines.indexOf("---") + 1; i < lines.length; i++) {
    const text = lines[i]!;
    if (!text.trim()) { open = null; continue; }
    if (text.startsWith(DONE)) { if (open) open.done = true; continue; }
    if (!open) notes.push(open = { line: i + 1, last: i + 1, text, done: false });
    else { open.text += `\n${text}`; open.last = i + 1; }
  }
  return notes.filter((n) => !n.done).map(({ line, last, text }) => ({ line, last, text }));
}

/** Adds a line under a note saying what happened to it. Robyn's own text is never changed. */
export function handled(data: string, line: number, what: string): void {
  const note = inbox(data).find((n) => n.line === line);
  if (!note) throw new Error(`No note waiting on line ${line}`);
  const lines = readFileSync(join(data, "inbox.md"), "utf8").split("\n");
  lines.splice(note.last, 0, `${DONE} ${today()}: ${what}`);
  writeText(data, "inbox.md", lines.join("\n"));
}
