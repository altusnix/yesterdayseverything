import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { today } from "../../skills/concept-collector/scripts/store.ts";
import type { State } from "../../skills/concept-collector/scripts/schema.ts";
import { episodeDir } from "../shared/episode.ts";
import { readProduction, sha256, writeProduction } from "../shared/production.ts";
import type { Production } from "../shared/production.ts";
import { storyboard } from "../timeline/storyboard.ts";
import { finished, packageVideo } from "./package.ts";

// The storyboard and the video each have a state, the same way a concept's steps do.

export const PARTS = ["storyboard", "video"] as const;
export type Part = (typeof PARTS)[number];
interface Options { data?: string; cache?: string }

function started(root: string, slug: string): Production {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  return production;
}
/** What Robyn would be looking at. It changes with the work, so "needs approval" never outlives what it was said about. */
function versionOf(here: string, production: Production, part: Part): string | null {
  const text = (file: string) => (existsSync(join(here, file)) ? readFileSync(join(here, file), "utf8") : "");
  if (part === "storyboard") return text("storyboard.json") ? sha256(text("storyboard.json")) : null;
  return finished(here, production).wrong ? null : sha256(`${production.stages.render!.inputs} ${text("metadata.json")}`);
}

/** Where each part is. Null means there's nothing to look at yet. */
export function partStates(root: string, slug: string): Record<Part, State | null> {
  const production = started(root, slug);
  const here = episodeDir(root, slug);
  const stateOf = (part: Part, made: boolean): State | null => {
    const version = versionOf(here, production, part);
    if (!made) return null;
    return production.approvals[part] ? "accepted" : version && production.ready?.[part] === version ? "needs-approval" : "created";
  };
  return { storyboard: stateOf("storyboard", existsSync(join(here, "storyboard.json"))), video: stateOf("video", existsSync(join(here, "timeline.json")) && Boolean(production.stages.render)) };
}

/** Says a part is ready for Robyn, or takes that back. It never approves anything. */
export function markPart(root: string, slug: string, part: Part, ready: boolean, { data, cache }: Options = {}): void {
  if (started(root, slug).approvals[part]) throw new Error(`The ${part} is already approved. Reopen it first`);
  if (ready && part === "storyboard") {
    const { problems, gaps } = storyboard(root, slug, undefined, { data, cache });
    if (problems.length) throw new Error(`The storyboard doesn't pass its checks: ${problems.join("; ")}`);
    if (gaps.length) throw new Error(`The storyboard still has ${gaps.length} gaps to fill`);
  }
  if (ready && part === "video") {
    const { blocking } = packageVideo(root, slug, { data });
    if (blocking.length) throw new Error(`The video isn't ready to approve:\n${blocking.map((b) => `- ${b}`).join("\n")}`);
  }
  const production = started(root, slug);
  const version = versionOf(episodeDir(root, slug), production, part);
  if (ready && !version) throw new Error(`There's no ${part} to approve yet`);
  writeProduction(root, slug, { ...production, ready: { ...production.ready, [part]: ready ? version! : undefined } });
}

/** Clears an approval so the work can change. Reopening the storyboard clears the video's too. */
export function reopenPart(root: string, slug: string, part: Part, why: string): void {
  if (!why.trim()) throw new Error("Say why it's being reopened");
  const production = started(root, slug);
  if (!production.approvals[part]) throw new Error(`The ${part} isn't approved, so there's nothing to reopen`);
  const approvals = part === "storyboard" ? { storyboard: null, video: null } : { ...production.approvals, video: null };
  writeProduction(root, slug, { ...production, approvals, ready: {} });
}

/** Saves what video-qa said about the build that's there now. A new build needs a new look. */
export function saveQa(root: string, slug: string, result: string | undefined, notes: string[]): void {
  if (result !== "pass" && result !== "fail") throw new Error("Add --result pass or --result fail");
  if (result === "fail" && !notes.length) throw new Error("Add a --note for each thing to fix");
  const production = started(root, slug);
  const { wrong } = finished(episodeDir(root, slug), production);
  if (wrong) throw new Error(wrong);
  writeProduction(root, slug, { ...production, qa: { result, date: today(), notes, inputs: production.stages.render!.inputs } });
}
