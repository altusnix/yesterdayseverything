import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { FOLDERS, STEPS } from "../../skills/concept-collector/scripts/schema.ts";
import type { Concept, Idea, Playlist, Source } from "../../skills/concept-collector/scripts/schema.ts";
import { readJson, today } from "../../skills/concept-collector/scripts/store.ts";
import { defineAgent } from "../shared/agent.ts";
import { addBacklogRow, readBacklog, slugify } from "../shared/backlog.ts";
import { createEpisode, episodeDir, moveEpisode, readEpisode } from "../shared/episode.ts";
import { put, putJson, readProduction, sha256, writeProduction } from "../shared/production.ts";
import type { Production } from "../shared/production.ts";
import { readScript } from "../shared/script.ts";
import { STATUSES } from "../shared/status.ts";
import { copyAssets, playlistFolder, sortAssets } from "./assets.ts";
import type { Sorted } from "./assets.ts";

export const ASSETS = join(homedir(), "Desktop/Yesterdays Everything/Playlists Assets");
const SITE = "http://localhost:8795";
/** Script approvals before this day were asked for before they counted as Gate 1. */
const GATE_1_SINCE = "2026-12-31";

export interface StartOptions {
  /** Robyn's words clearing an older script approval for video. */
  said?: string;
  /** Unmatched files Robyn confirmed are for this video. */
  confirm?: string[];
  data?: string;
  assets?: string;
}
export interface Started { slug: string; title: string; changed: string[]; assets: Sorted; flags: Production["flags"] }

interface Found { concept: Concept; dir: string }

function allConcepts(data: string): Found[] {
  return FOLDERS.flatMap((folder) => {
    const home = join(data, "concepts", folder);
    if (!existsSync(home)) return [];
    return readdirSync(home).map((name) => join(home, name)).filter((dir) => existsSync(join(dir, "concept.json")))
      .map((dir) => ({ dir, concept: readJson<Concept>(dir, "concept.json") }));
  });
}

/** Any page of the concept works, as do its file path and its short name. */
function findByLink(link: string, concepts: readonly Found[]): Found {
  const path = decodeURIComponent(link.trim().replace(/^[a-z]+:\/\/[^/]*/i, "").replace(/[?#].*$/, ""));
  const matches = concepts.filter(({ concept: c }) => path.split("/").includes(c.slug) || `/${path}/`.includes(`/${c.site}/`));
  if (matches.length !== 1) throw new Error(`${matches.length ? "More than one" : "No"} concept matches ${link}. Concepts: ${concepts.map((c) => c.concept.slug).join(", ") || "none yet"}`);
  return matches[0]!;
}

function checkReady(c: Concept): void {
  const waiting = STEPS.filter((step) => !c.approvals[step]);
  const check = c.sections.factcheck;
  const why = waiting.length ? `Robyn hasn't approved the ${waiting.join(", ")}`
    : !c.finished ? "the concept isn't finished"
    : check?.result !== "pass" ? "its fact-check hasn't passed"
    : c.needsOk.length ? `Robyn still has to OK: ${c.needsOk.join("; ")}` : null;
  if (why) throw new Error(`${c.slug} can't become a video yet: ${why}. That's a job for concept-collector`);
}

function scriptApproval(c: Concept): Production["script"] {
  const said = c.history.flatMap((h) => /^Script approved: “([\s\S]*)”$/.exec(h.event)?.[1] ?? []);
  return { sha256: "", approvedOn: c.approvals.script!.date, approval: said.length, said: said.at(-1) ?? "" };
}

/** Finds the concept's backlog row, or adds one. Returns its id and whether it's new. */
function backlogId(root: string, data: string, c: Concept, playlist: Playlist): { id: string; added: boolean } {
  const rows = readBacklog(root);
  const idea = readJson<Idea[]>(data, "ideas.json").find((i) => i.id === c.idea);
  const names = [c.slug, c.idea, slugify(c.title)];
  const row = rows.find((r) => names.includes(slugify(r.title)));
  if (row) return { id: row.id, added: false };
  // The idea's title usually makes the same short name as the concept, which keeps the two easy to match up.
  const title = idea && slugify(idea.title) === c.slug ? idea.title : c.title;
  const series = [playlist.name, ...playlist.otherNames].find((name) => rows.some((r) => r.series === name)) ?? playlist.name;
  return { id: addBacklogRow(root, { series, title, notes: `From the concept ${c.slug}` }), added: true };
}

const bullets = (items: readonly string[]) => items.map((item) => `- ${item}`).join("\n") || "- None";
const cell = (text: string) => text.replaceAll("|", "\\|").replace(/\s+/g, " ");

function episodeFiles(c: Concept, script: string, sources: readonly Source[], series: string, link: string): Record<string, string> {
  const { summary, plan, facts, factcheck } = c.sections;
  const json = (value: unknown) => JSON.stringify(value, null, 2) + "\n";
  return {
    "script.md": script,
    "brief.md": [`# ${c.title}`, `- Series: ${series}\n- Concept: ${link}`,
      "## Story", summary?.story ?? "", "## Why it matters today", summary?.whyToday ?? "",
      "## Chapters", bullets(plan?.chapters ?? readScript(script).map((s) => s.heading)), "## Main questions", bullets(plan?.questions ?? []),
      "## Where sources disagree", bullets((facts ?? []).filter((f) => f.kind === "disputed").map((f) => f.text)), "## Risks", bullets(plan?.risks ?? [])].join("\n\n") + "\n",
    "sources.json": json(sources.map(({ id, title, author, date, url, type }) => ({
      id, title, author, date, url, type,
      facts: (facts ?? []).flatMap((f) => f.citations.filter((x) => x.source === id).map((x) => ({ fact: f.text, kind: f.kind, quote: x.quote, where: x.where }))),
    }))),
    "claims.json": json(readScript(script).flatMap((s) => s.sentences.filter((x) => x.sources.length)
      .map((x) => ({ section: s.heading, text: x.text, sources: x.sources, confidence: "fact-check passed" })))),
    "factcheck.md": [`# Fact-check: ${factcheck!.result}`, `${factcheck!.date}. Checked by: ${factcheck!.checkedBy}`,
      ["| Claim | Verdict | Note |", "| --- | --- | --- |", ...factcheck!.lines.map((l) => `| ${cell(l.claim)} | ${cell(l.verdict)} | ${cell(l.note)} |`)].join("\n"),
      "## Flags for Robyn", bullets(factcheck!.flags)].join("\n\n") + "\n",
  };
}

/** Finds the linked concept and checks everything about it. Only reads. */
function prepare(root: string, link: string, { said = "", confirm = [], data = join(root, "concept-data"), assets = ASSETS }: StartOptions) {
  const concepts = allConcepts(data);
  const { concept: c, dir } = findByLink(link, concepts);
  checkReady(c);

  const page = `${SITE}/${c.site}/index.html`;
  const text = readFileSync(join(dir, "script.md"), "utf8");
  const script = { ...scriptApproval(c), sha256: sha256(text) };
  const playlist = readJson<Playlist[]>(data, "playlists.json").find((p) => p.id === c.playlist);
  if (!playlist) throw new Error(`No playlist called ${c.playlist}`);
  const wanted = c.sections.sources ?? [];
  const sources = readJson<Source[]>(data, "sources.json").filter((s) => wanted.includes(s.id));
  const missing = [...new Set([...wanted, ...readScript(text).flatMap((s) => s.sentences.flatMap((x) => x.sources))])].filter((id) => !sources.some((s) => s.id === id));
  if (missing.length) throw new Error(`The script or concept uses sources it doesn't list: ${missing.join(", ")}`);

  const names = [c.slug, c.idea, slugify(c.title)];
  const known = existsSync(join(root, "episodes")) ? readdirSync(join(root, "episodes")).filter((name) => existsSync(join(root, "episodes", name, "status.json"))) : [];
  const slug = known.find((name) => readProduction(root, name)?.concept === c.slug) ?? known.find((name) => names.includes(name));
  const before = slug ? readProduction(root, slug) : null;
  if (slug) {
    const { status } = readEpisode(root, slug);
    if (before && before.concept !== c.slug) throw new Error(`episodes/${slug} already belongs to the concept ${before.concept}`);
    if (!before && status !== "idea") throw new Error(`episodes/${slug} is already ${status}, and it wasn't made from this concept`);
    if (before && before.script.sha256 !== script.sha256) {
      if (script.approval <= before.script.approval) throw new Error(`The script changed after Robyn approved it. Reopen it in concept-collector and ask for approval again`);
      if (STATUSES.indexOf(status) > STATUSES.indexOf("script_approved")) throw new Error(`The script changed, but ${slug} is already ${status}. Ask Robyn what to do`);
    }
  }

  let cleared = before?.clearedForVideo?.approval === script.approval ? before.clearedForVideo : null;
  if (!cleared && script.approvedOn < GATE_1_SINCE) {
    if (said.trim()) cleared = { said: said.trim(), date: today(), approval: script.approval };
  }
  const needsClearing = !cleared && script.approvedOn < GATE_1_SINCE;
  const folder = playlistFolder(assets, playlist);
  const confirmedAssets = [...new Set([...(before?.confirmedAssets ?? []), ...confirm])];
  const sorted = sortAssets(folder, c.slug, concepts.map((x) => x.concept), confirmedAssets);
  const flags = c.sections.factcheck!.flags.map((flag) => ({
    text: flag, needsOk: /needs? Robyn['’]s OK/i.test(flag), ok: before?.flags.find((f) => f.text === flag)?.ok ?? null,
  }));
  return { c, data, page, text, script, playlist, sources, slug, before, cleared, needsClearing, folder, confirmedAssets, sorted, flags };
}

/** Turns a finished concept into an episode folder. Everything is checked before anything is written. */
function intake(root: string, link: string, options: StartOptions): Started {
  const { c, data, page, text, script, playlist, sources, before, cleared, needsClearing, folder, confirmedAssets, sorted, flags, ...found } = prepare(root, link, options);
  if (needsClearing) throw new Error(`Robyn approved this script on ${script.approvedOn}, before that counted as Gate 1. Ask once if it's cleared for video, then add --said "<their words>"`);
  let { slug } = found;
  const changed: string[] = [];
  if (!slug) {
    const { id, added } = backlogId(root, data, c, playlist);
    slug = createEpisode(root, id).slug;
    changed.push(...(added ? [`backlog row ${id}`] : []), "episode folder");
  }
  const here = episodeDir(root, slug);
  const sameScript = before?.script.sha256 === script.sha256;
  if (writeProduction(root, slug, {
    concept: c.slug, link: page, script, clearedForVideo: cleared, flags, confirmedAssets,
    stages: sameScript ? before.stages : {}, approvals: sameScript ? before.approvals : { storyboard: null, video: null },
  })) changed.push("production.json");
  const { series, status } = readEpisode(root, slug);
  for (const [name, content] of Object.entries(episodeFiles(c, text, sources, series, page))) if (put(join(here, name), content)) changed.push(name);
  const copied = copyAssets(folder, here, sorted.use);
  if (copied) changed.push(`${copied} asset files`);
  if (putJson(join(here, "rights.json"), sorted.use.map((e) => ({ ...e, file: `assets/${e.file}` })))) changed.push("rights.json");
  for (const next of STATUSES.slice(STATUSES.indexOf(status) + 1, STATUSES.indexOf("script_approved") + 1)) {
    moveEpisode(root, slug, next, next === "script_approved" ? { by: "Robyn", link: page, date: script.approvedOn } : undefined);
    changed.push(`status ${next}`);
  }
  return { slug, title: c.title, changed, assets: sorted, flags };
}

export interface Checked {
  title: string; playlist: string; page: string; scriptPage: string; approvedOn: string; started: boolean; needsClearing: boolean;
  assets: Sorted; flags: Production["flags"];
}

/** Shows which concept a link points to, so Robyn can confirm it before anything starts. */
export function check(link: string, root: string, options: StartOptions = {}): Checked {
  const { c, page, script, playlist, before, needsClearing, sorted, flags } = prepare(root, link, options);
  return { title: c.title, playlist: playlist.name, page, scriptPage: page.replace("index.html", "script.html"), approvedOn: script.approvedOn, started: !!before, needsClearing, assets: sorted, flags };
}

export async function start(link: string, root?: string, options: StartOptions = {}): Promise<Started> {
  let result: Started | undefined;
  await defineAgent({ name: "intake", run: async (context) => { result = intake(context.root, link, options); } })(undefined, root);
  return result!;
}

/** Records Robyn's OK on something the fact-check flagged. */
export function okFlag(root: string, slug: string, words: string, said: string): string {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started`);
  if (!said.trim()) throw new Error("An OK needs Robyn's own words. Ask, and wait for the answer");
  const matches = production.flags.filter((f) => f.needsOk && words.trim() && f.text.includes(words));
  if (matches.length !== 1) throw new Error(`${matches.length ? "More than one flag matches" : "No flag that needs an OK matches"} “${words}”`);
  matches[0]!.ok = { said: said.trim(), date: today() };
  writeProduction(root, slug, production);
  return matches[0]!.text;
}
