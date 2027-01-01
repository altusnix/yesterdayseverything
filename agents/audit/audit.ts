import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import { refusal } from "../intake/assets.ts";
import { fileName, filesHash } from "../render/index.ts";
import type { Credited } from "../metadata/credits.ts";
import { readBacklog } from "../shared/backlog.ts";
import { episodeDir, readEpisode } from "../shared/episode.ts";
import { readProduction, sha256 } from "../shared/production.ts";
import { readScript } from "../shared/script.ts";
import { STATUSES, checkMove } from "../shared/status.ts";
import type { Status } from "../shared/status.ts";
import { onScreen } from "../metadata/credits.ts";
import { pictured } from "../timeline/storyboard.ts";
import type { Shot } from "../timeline/storyboard.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";

export const AREAS = ["Approvals", "Rights", "Sources", "Repo"] as const;
export interface Finding { area: (typeof AREAS)[number]; text: string;
  /** False means it may be fine, and needs someone to judge it. */
  broken: boolean }
export interface Audited { slug: string; status: string; findings: Finding[]; /** What couldn't be checked, because the episode isn't there yet. */ skipped: string[] }

const reached = (now: Status, step: Status) => STATUSES.indexOf(now) >= STATUSES.indexOf(step);

/** Checks an episode's paper trail. Only reads, and carries on past a problem so one doesn't hide the rest. */
export function audit(root: string, slug: string, { data = join(root, "concept-data") }: { data?: string } = {}): Audited {
  const here = episodeDir(root, slug);
  const episode = readEpisode(root, slug);
  const production = readProduction(root, slug);
  const findings: Finding[] = [];
  const skipped: string[] = [];
  const add = (area: Finding["area"], broken: boolean) => (ok: unknown, text: string) => { if (!ok) findings.push({ area, broken, text }); };
  const has = (file: string) => existsSync(join(here, file));
  const text = (file: string) => (has(file) ? readFileSync(join(here, file), "utf8") : "");
  const json = <T>(file: string, none: T): T => (has(file) ? JSON.parse(text(file)) as T : none);

  // Approvals
  const gate = add("Approvals", true);
  gate(episode.history[0]?.status === "idea", "Its history doesn't start at idea");
  episode.history.forEach((step, i) => {
    const before = episode.history[i - 1];
    if (before) try { checkMove(before.status, step.status, step.approval); } catch (error) { gate(false, (error as Error).message); }
    if (step.approval) gate(step.approval.by === "Robyn", `${step.status} was approved by ${step.approval.by || "nobody"}, not Robyn`);
  });
  gate(episode.history.at(-1)?.status === episode.status, `status.json says ${episode.status}, but its history ends at ${episode.history.at(-1)?.status ?? "nothing"}`);
  const row = readBacklog(root).find((r) => r.id === episode.id);
  gate(row?.status === episode.status, `backlog.csv says ${row?.status ?? "nothing about it"}, and status.json says ${episode.status}`);
  if (production) {
    gate(sha256(text("script.md")) === production.script.sha256, "script.md isn't the wording Robyn approved");
    try {
      const { concept, dir } = findConcept(data, production.concept);
      gate(concept.approvals.pitch && concept.approvals.concept && concept.approvals.script, "The concept is missing one of Robyn's three approvals");
      gate(sha256(readFileSync(join(dir, "script.md"), "utf8")) === production.script.sha256, "The concept's script is different from the episode's");
      gate(!concept.needsOk.length, `Robyn still has to OK: ${concept.needsOk.join("; ")}`);
      gate(concept.sections.factcheck?.result === "pass", "The concept's fact-check hasn't passed");
    } catch (error) { gate(false, (error as Error).message); }
    const { storyboard, video } = production.approvals;
    gate(production.script.said.trim(), "There's no record of Robyn's words approving the script");
    for (const [name, yes] of Object.entries({ storyboard, video })) if (yes) gate(yes.said.trim() && yes.date, `The ${name} approval is missing Robyn's words or the date`);
    if (storyboard) gate(production.stages.storyboard?.inputs === sha256(text("storyboard.json")), "The storyboard changed after Robyn approved it");
    if (production.stages.render || video) gate(storyboard, "There's a built video with no approved storyboard");
    if (video && has("timeline.json")) {
      const files = json<VideoTimeline[]>("timeline.json", []).map((v) => join(here, `render${fileName(v.name)}.mp4`));
      gate(files.every((f) => existsSync(f)) && filesHash(files) === production.stages.render?.inputs, "The video files aren't the ones Robyn approved");
    }
    if (reached(episode.status, "produced")) gate(video, `It's ${episode.status}, but Robyn hasn't approved the video`);
  } else skipped.push("Storyboard and video approvals: it wasn't made with storyboard-producer");

  // Rights
  const right = add("Rights", true);
  const entries = json<(Credited & { date_retrieved?: string })[]>("rights.json", []);
  const files = has("assets") ? readdirSync(join(here, "assets"), { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith(".")).map((f) => `assets/${join(f.parentPath, f.name).slice(join(here, "assets").length + 1)}`) : [];
  if (!entries.length && !files.length) skipped.push("Rights: no pictures, film or sound yet");
  for (const f of files) right(entries.some((e) => e.file === f), `${f} has no entry in rights.json`);
  for (const e of entries) {
    const why = refusal(e);
    right(!why, `${e.file} can't be used: ${why}`);
    right(files.includes(e.file), `${e.file} is in rights.json, but the file is gone`);
    right(e.source_url || e.ai_generated, `${e.file} has no source link`);
    right(e.date_retrieved, `${e.file} has no date retrieved`);
    if (e.confirmed_by_user) add("Rights", false)(false, `${e.file} was cleared by Robyn's OK. Its wording: “${e.rights_statement}”`);
  }
  if (has("storyboard.json")) {
    const used = new Set(pictured(json<{ shots: Shot[] }>("storyboard.json", { shots: [] }).shots).map((p) => p.asset));
    for (const asset of used) right(entries.some((e) => e.file === asset), `The storyboard uses ${asset}, which isn't in rights.json`);
    const thumbs = json<{ asset: string }[]>("thumbs/options.json", []).map((t) => t.asset);
    const shown = entries.filter((e) => used.has(e.file) || thumbs.includes(e.file));
    for (const e of shown) right(onScreen(e), `${e.file} is used with no credit to show on screen`);
    if (has("metadata.json")) {
      const made = shown.some((e) => e.ai_generated);
      right(json<{ containsSyntheticMedia?: boolean }>("metadata.json", {}).containsSyntheticMedia === made, `metadata.json has the wrong AI flag. It should be ${made}`);
    }
  } else skipped.push("Which pictures the video uses: no storyboard yet");

  // Sources
  const source = add("Sources", true);
  const maybe = add("Sources", false);
  const sources = json<{ id: string; title: string; url: string; type: string }[]>("sources.json", []);
  if (reached(episode.status, "researched")) {
    source(sources.filter((s) => s.type === "primary").length >= 3, `It has ${sources.filter((s) => s.type === "primary").length} primary sources, and needs three`);
    for (const s of sources) source(/^https?:\/\//.test(s.url), `${s.id} (${s.title}) has no link`);
  }
  if (has("script.md")) {
    const script = readScript(text("script.md"));
    const all = script.flatMap((s) => s.sentences.map((x) => ({ ...x, heading: s.heading })));
    const cited = [...new Set(all.flatMap((x) => x.sources))];
    for (const id of cited) source(sources.some((s) => s.id === id), `The script cites ${id}, which isn't in sources.json`);
    source(!/\[TODO/i.test(text("script.md")), "The script still has a [TODO]");
    for (const x of all) if (!x.sources.length) maybe(false, `No source in ${x.heading}: “${x.text}”`);
    if (reached(episode.status, "scripted")) {
      source(/^# Fact-check: pass$/m.test(text("factcheck.md")) || (!production && has("factcheck.md")), "There's no passing fact-check");
      if (!production && has("factcheck.md")) maybe(false, "Read factcheck.md and confirm that it passed");
    }
    if (has("description.txt")) for (const s of sources.filter((x) => cited.includes(x.id))) source(text("description.txt").includes(s.url), `The description doesn't list ${s.id} (${s.title})`);
  } else skipped.push("Script, fact-check and source tags: no script yet");
  return { slug, status: episode.status, findings, skipped };
}

/** Checks what git is holding that it never should. */
export function auditRepo(root: string): Finding[] {
  const tracked = execFileSync("git", ["-C", root, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 1e8 }).split("\0").filter(Boolean);
  const never: [RegExp, string][] = [
    [/(^|\/)\.env(\.(?!example$).*)?$/, "may hold secrets"], [/\.(mp3|wav|mp4|mov)$/i, "is audio or video"],
    [/\.(psd|psb)$/i, "is a Photoshop file"], [/^episodes\/[^/]+\/assets\//, "is an episode asset"], [/(^|\/)(ledger\.csv|receipts\/)/i, "looks like finance records"],
  ];
  return tracked.flatMap((f) => never.filter(([p]) => p.test(f)).map(([, why]) => ({ area: "Repo" as const, broken: true, text: `${f} is in git, and it ${why}` })));
}

export const episodes = (root: string): string[] => {
  const dir = join(root, "episodes");
  return existsSync(dir) ? readdirSync(dir).filter((s) => existsSync(join(dir, s, "status.json"))).sort() : [];
};
