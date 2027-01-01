import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { today } from "../../skills/concept-collector/scripts/store.ts";
import { putJson } from "../shared/production.ts";
import type { Shot } from "./storyboard.ts";

// What Robyn has asked to change on storyboards, kept for every later concept so the same thing isn't drawn twice.

export interface Edit {
  n: number; date: string; episode: string;
  /** Robyn's own words. */
  said: string;
  /** What changed on the board because of it. */
  changes: string[];
  /** What to do on every storyboard from now on. Null when it only suits this one. */
  rule: string | null;
  /** The later edit that took this rule's place. */
  replacedBy?: number;
}
/** What came with a change: Robyn's words, and the rule to keep or why there isn't one. */
export interface Asked { said: string; rule?: string; onlyHere?: boolean; replaces?: number }

const fileIn = (root: string) => join(root, "episodes/storyboard-edits.json");
export const readEdits = (root: string): Edit[] => (existsSync(fileIn(root)) ? JSON.parse(readFileSync(fileIn(root), "utf8")) as Edit[] : []);
/** The rules that still stand, oldest first. */
export const rules = (root: string): (Edit & { rule: string })[] => readEdits(root).filter((e): e is Edit & { rule: string } => e.rule !== null && !e.replacedBy);

/** Stops before anything is saved if a part is missing. */
export function checkAsked(root: string, asked: Asked): void {
  if (!asked.said.trim()) throw new Error("A change Robyn asked for needs Robyn's own words in --said");
  if (!!asked.rule?.trim() === !!asked.onlyHere) throw new Error("Add --rule with what to do on every storyboard from now on, or --only-here if it only suits this one");
  if (asked.replaces !== undefined && (asked.onlyHere || !rules(root).some((e) => e.n === asked.replaces))) throw new Error(`There's no rule ${asked.replaces} to replace, or no new rule to put in its place`);
}

export function saveEdit(root: string, episode: string, asked: Asked, changes: string[]): void {
  const all = readEdits(root);
  const n = (all.at(-1)?.n ?? 0) + 1;
  for (const e of all) if (e.n === asked.replaces) e.replacedBy = n;
  putJson(fileIn(root), [...all, { n, date: today(), episode, said: asked.said.trim(), changes, rule: asked.rule?.trim() || null }]);
}

const NAMES = { type: "kind", size: "shot size", move: "camera", into: "transition", transition: "transition note", beat: "quiet before it", seconds: "length", text: "words on screen", need: "what's needed", why: "action" } as const;
const range = ([a, b]: [number, number]) => (a === b ? `Line ${a}` : `Lines ${a} to ${b}`);

/** What's different between two shot lists, in plain words. */
export function changesBetween(before: readonly Shot[], after: readonly Shot[], titleOf: (file: string) => string): string[] {
  const named = (shots: readonly Shot[]) => {
    const seen = new Map<string, number>();
    return new Map(shots.map((s): [string, Shot] => {
      const name = s.lines ? range(s.lines) : `The ${s.type} shot${s.type === "chapter" ? ` “${s.text?.[0]}”` : ""}`;
      const count = (seen.get(name) ?? 0) + 1;
      seen.set(name, count);
      return [count > 1 ? `${name} (${count})` : name, s];
    }));
  };
  const pictures = (s: Shot) => (s.cuts ?? (s.asset === undefined ? [] : [{ asset: s.asset }])).map((c) => titleOf(String(c.asset))).join(", ") || "none";
  const say = (value: unknown) => (value === undefined ? "none" : Array.isArray(value) ? value.join(" / ") : String(value));
  const [old, now] = [named(before), named(after)];
  const out: string[] = [];
  for (const [name, s] of now) {
    const was = old.get(name);
    if (!was) { out.push(`${name}: added, ${s.type}`); continue; }
    const parts = Object.entries(NAMES).flatMap(([key, label]) => {
      const [a, b] = [say(was[key as keyof Shot]), say(s[key as keyof Shot])];
      return a === b ? [] : [`${label} from ${a} to ${b}`];
    });
    if (pictures(was) !== pictures(s)) parts.push(`picture from ${pictures(was)} to ${pictures(s)}`);
    // Close-ups, maps and the rest are too long to spell out.
    if (!parts.length && JSON.stringify(was) !== JSON.stringify(s)) parts.push("framing or details");
    if (parts.length) out.push(`${name}: ${parts.join(", ")}`);
  }
  for (const [name, s] of old) if (!now.has(name)) out.push(`${name}: taken out, ${s.type}`);
  if (!out.length && JSON.stringify(before) !== JSON.stringify(after)) out.push("Shots moved to a new order");
  return out;
}
