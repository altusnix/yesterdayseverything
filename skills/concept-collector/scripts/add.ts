import { readFileSync } from "node:fs";
import { join } from "node:path";
import { change } from "./change.ts";
import { matches } from "./duplicates.ts";
import { FIELDS } from "./schema.ts";
import type { CalendarEntry, Correction, Idea, Run, Source } from "./schema.ts";
import { parseCsv, readJson, slugify, toCsvLine, today, writeJson, writeText } from "./store.ts";
import { sessionUsage } from "./usage.ts";

type Row = Record<string, unknown>;
export const KINDS = ["idea", "alias", "source", "keyword", "anniversary", "correction", "run", "youtube"] as const;
export type Kind = (typeof KINDS)[number];

function noTypos(row: Row, allowed: readonly string[]): void {
  const odd = Object.keys(row).filter((key) => !allowed.includes(key));
  if (odd.length) throw new Error(`Unknown fields: ${odd.join(", ")}. Use ${allowed.join(", ")}`);
}
const nextNumber = (ids: string[]) => Math.max(0, ...ids.map((id) => Number(id.slice(1)) || 0)) + 1;
const sameUrl = (url: string) => url.replace(/#.*$/, "").replace(/\/+$/, "");
const union = (a: string[], b: unknown) => [...new Set([...a, ...((b as string[] | undefined) ?? [])])];

function addIdea(data: string, row: Row): string {
  noTypos(row, FIELDS["ideas.json"]);
  const ideas = readJson<Idea[]>(data, "ideas.json");
  const idea = { kind: "topic", alsoFits: [], date: today(), status: "saved", reason: null, note: "", links: [], from: null, alsoCalled: [], different: [], ...row } as unknown as Idea;
  idea.id ||= slugify(idea.title ?? "");
  if (ideas.some((i) => i.id === idea.id)) throw new Error(`There's already an idea called ${idea.id}`);
  // A pitch belongs to its topic, so it's meant to be close to it.
  const close = idea.kind === "pitch" ? [] : matches(idea.title, ideas).filter((m) => !idea.different.some((d) => d.from === m.id));
  if (close.length) {
    throw new Error(`“${idea.title}” may be a repeat of ${close.map((m) => `${m.id} (${m.status})`).join(", ")}.\nIf it's the same story, add it as an alias. If not, add "different": [{"from": "<id>", "why": "<how it differs>"}]`);
  }
  writeJson(data, "ideas.json", [...ideas, idea]);
  return idea.id;
}
function addAlias(data: string, row: Row): string {
  noTypos(row, ["id", "title"]);
  const ideas = readJson<Idea[]>(data, "ideas.json");
  const idea = ideas.find((i) => i.id === row.id);
  if (!idea || !row.title) throw new Error(`An alias needs the id of an idea and the other title. No idea called ${row.id}`);
  idea.alsoCalled = union(idea.alsoCalled, [row.title]);
  writeJson(data, "ideas.json", ideas);
  return idea.id;
}
function addSource(data: string, row: Row): string {
  noTypos(row, FIELDS["sources.json"]);
  const sources = readJson<Source[]>(data, "sources.json");
  const known = sources.find((s) => s.id === row.id || (typeof row.url === "string" && sameUrl(s.url) === sameUrl(row.url)));
  if (known) {
    const { id: _, url: __, usedBy, problems, ...rest } = row;
    Object.assign(known, rest, { usedBy: union(known.usedBy, usedBy), problems: union(known.problems, problems) });
  } else {
    if (row.id) throw new Error(`No source called ${row.id}. Leave the id out to add a new one`);
    sources.push({
      author: "", date: "", note: "", goodFor: "", score: null, scoreReason: "", usedBy: [], lastOpened: null, problems: [], ...row, id: `S${nextNumber(sources.map((s) => s.id))}`,
    } as unknown as Source);
  }
  writeJson(data, "sources.json", sources);
  return (known ?? sources.at(-1)!).id;
}
function addAnniversary(data: string, row: Row): string {
  noTypos(row, FIELDS["calendar.json"]);
  const calendar = readJson<CalendarEntry[]>(data, "calendar.json");
  const entry = { ...row, id: slugify(`${row.date} ${row.event}`) } as unknown as CalendarEntry;
  if (!calendar.some((c) => c.id === entry.id)) writeJson(data, "calendar.json", [...calendar, entry]);
  return entry.id;
}
function addCorrection(data: string, row: Row): string {
  noTypos(row, FIELDS["corrections.json"]);
  const corrections = readJson<Correction[]>(data, "corrections.json");
  const entry = { date: today(), ...row, id: `C${nextNumber(corrections.map((c) => c.id))}` } as unknown as Correction;
  writeJson(data, "corrections.json", [...corrections, entry]);
  const sources = readJson<Source[]>(data, "sources.json");
  for (const s of sources) if (s.id === entry.source && s.score !== null) {
    s.score = Math.max(1, s.score - 1);
    s.scoreReason = `${s.scoreReason} Lowered after correction ${entry.id}.`.trim();
  }
  writeJson(data, "sources.json", sources);
  return entry.id;
}
function addKeyword(data: string, row: Row): string {
  const columns = FIELDS["keywords.csv"];
  noTypos(row, columns);
  const full: Row = { where: "Web search", date: today(), ...row };
  const text = readFileSync(join(data, "keywords.csv"), "utf8");
  writeText(data, "keywords.csv", text + (text.endsWith("\n") ? "" : "\n") + toCsvLine(columns.map((c) => String(full[c] ?? ""))));
  return String(row.term);
}
/** A video keeps one row. Adding it again updates its numbers. */
function addVideo(data: string, row: Row): string {
  const columns = FIELDS["logs/youtube.csv"];
  noTypos(row, columns);
  const [, ...rows] = parseCsv(readFileSync(join(data, "logs/youtube.csv"), "utf8"));
  const at = columns.indexOf("link");
  let cells = rows.find((r) => r[at] === row.link);
  if (!cells) rows.push(cells = columns.map(() => ""));
  columns.forEach((c, i) => { if (c in row) cells[i] = String(row[c]); });
  writeText(data, "logs/youtube.csv", [columns, ...rows].map(toCsvLine).join(""));
  return String(row.link);
}
/** Tokens and cost come from Claude Code's logs. "since" is the time the run started. */
function addRun(data: string, { since, ...row }: Row): string {
  noTypos(row, FIELDS["logs/runs.jsonl"]);
  const session = String(row.session ?? process.env.CLAUDE_CODE_SESSION_ID ?? "");
  const run = { date: today(), offered: [], chosen: null, approvals: [], searches: 0, opened: 0, ...row, session, ...sessionUsage(session, { since: since as string | undefined }) } as Run;
  const text = readFileSync(join(data, "logs/runs.jsonl"), "utf8");
  writeText(data, "logs/runs.jsonl", text + JSON.stringify(run) + "\n");
  return run.date;
}

const ADD: Record<Kind, (data: string, row: Row) => string> =
  { idea: addIdea, alias: addAlias, source: addSource, keyword: addKeyword, anniversary: addAnniversary, correction: addCorrection, run: addRun, youtube: addVideo };

/** Adds one entry or a list of them. If any of them has a problem, none are saved. */
export function add(data: string, kind: Kind, input: object | object[]): string[] {
  if (!KINDS.includes(kind)) throw new Error(`Add one of ${KINDS.join(", ")}`);
  return change(data, (dir) => (Array.isArray(input) ? input : [input]).map((row) => ADD[kind](dir, row as Row)));
}

/** Changes an idea's status, such as offered to rejected, with Robyn's reason. */
export function setIdea(data: string, id: string, status: Idea["status"], reason: string | null): void {
  change(data, (dir) => {
    const ideas = readJson<Idea[]>(dir, "ideas.json");
    const idea = ideas.find((i) => i.id === id);
    if (!idea) throw new Error(`No idea called ${id}`);
    if (status === "rejected" && !reason?.trim()) throw new Error("Ask Robyn for a one-word reason first");
    Object.assign(idea, { status, reason });
    writeJson(dir, "ideas.json", ideas);
  });
}
