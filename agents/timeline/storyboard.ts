import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import { html } from "../../skills/concept-collector/scripts/html.ts";
import type { Source } from "../../skills/concept-collector/scripts/schema.ts";
import { readJson, today } from "../../skills/concept-collector/scripts/store.ts";
import { CACHE, reviewAssets } from "../intake/review.ts";
import type { Checked } from "../intake/review.ts";
import { onScreen } from "../metadata/credits.ts";
import { episodeDir } from "../shared/episode.ts";
import { page } from "../shared/page.ts";
import { putJson, readProduction, sha256, writeProduction } from "../shared/production.ts";
import { readScript } from "../shared/script.ts";
import { MAP_SOURCE, checkMap, mapWords } from "./geo.ts";
import type { MapPlan } from "./geo.ts";

const WITH_ASSET = ["photo", "film", "document", "map"] as const;
const DRAWN = ["timeline", "comparison", "quote", "drawn-map"] as const;
const CARDS = ["opening", "chapter", "end"] as const;
export const TYPES = [...WITH_ASSET, ...DRAWN, ...CARDS, "gap"] as const;

export interface Shot {
  type: (typeof TYPES)[number];
  /** First and last line of the script it covers. Cards don't need any. */
  lines?: [number, number];
  /** Its number in the asset check. Saved as the file, so a new asset never shifts it. */
  asset?: number | string;
  /** How it moves on screen, such as "slow zoom in on the rope". */
  move?: string;
  /** The part of the picture to move toward or keep when it's cropped, from 0,0 at the top left to 1,1. */
  focus?: [number, number];
  /** Fills the frame and crops the edges. Without it, the whole picture shows. */
  fill?: boolean;
  /** Keeps a photo's color. Archive photos are black and white, so this is for museum objects. */
  color?: boolean;
  /** A box around part of a document: left, top, width and height, from 0 to 1. */
  highlight?: [number, number, number, number];
  /** Where each of a map's `text` names goes, from 0 to 1. */
  pins?: [number, number][];
  /** What a drawn map shows. */
  map?: MapPlan;
  /** Seconds into a film to start. */
  start?: number;
  /** Words on screen, besides the label and captions. */
  text?: string[];
  /** Source id for a quote, number or drawn fact. */
  source?: string;
  why: string;
  /** For a gap: what picture is needed, and what to search for. */
  need?: string;
  search?: string;
}
export interface Line { n: number; section: string; video: string; text: string; seconds: number }
interface Saved { script: string; shots: Shot[] }
export interface Storyboard { title: string; lines: Line[]; shots: (Shot & { label: string | null; seconds: number })[]; problems: string[]; gaps: Shot[]; page: string }
interface Options { data?: string; cache?: string }

// Starting points from the build plan. Robyn can change them after the first video.
const WORDS_A_MINUTE = 140;
const LONGEST_STILL = 12;
const MOST_USES = 3;

/** The script as numbered lines. Lengths are estimates until there's narration. */
export function numberLines(script: string): Line[] {
  let n = 0;
  return readScript(script).flatMap((s) => s.sentences.map(({ text }) => ({
    n: ++n, section: s.heading, video: /^Short \d/.test(s.heading) ? s.heading : "Video", text, seconds: (text.split(/\s+/).length / WORDS_A_MINUTE) * 60,
  })));
}

const plain = (text: string) => text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").toLowerCase();
const numbers = (text: string) => text.match(/\d[\d,.]*\d|\d/g) ?? [];

function load(root: string, slug: string, { data = join(root, "concept-data"), cache = CACHE }: Options) {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  const here = episodeDir(root, slug);
  const script = readFileSync(join(here, "script.md"), "utf8");
  const { concept } = findConcept(data, production.concept);
  const sources = readJson<Source[]>(data, "sources.json").filter((s) => concept.sections.sources?.includes(s.id));
  const { facts, timeline } = concept.sections;
  const known = plain([concept.title, script.replace(/\s*\[S\d+\]/g, ""), ...(facts ?? []).flatMap((f) => [f.text, ...f.citations.map((c) => c.quote)]),
    ...(timeline ?? []).flatMap((t) => [t.date, t.event])].join("\n"));
  const review = reviewAssets(root, slug, { data, cache });
  return { production, here, script, concept, sources, known, review, lines: numberLines(script), file: join(here, "storyboard.json"), page: join(cache, slug, "storyboard.html") };
}
type Loaded = ReturnType<typeof load>;

/** Everything wrong with a list of shots. Labels and lengths are worked out here, never typed in. */
function examine(shots: readonly Shot[], { lines, review, known, sources }: Loaded): Pick<Storyboard, "shots" | "problems"> {
  const problems: string[] = [];
  const known_ = new Set(numbers(known));
  const uses = new Map<string, number>();
  let next = 1;
  let last: { asset: string; video: string } | null = null;
  const done = shots.map((shot, i) => {
    const say = (problem: string) => problems.push(`Shot ${i + 1}: ${problem}`);
    const has = (list: readonly string[]) => list.includes(shot.type);
    const bad = !(TYPES as readonly string[]).includes(shot.type);
    if (bad) say(`“${shot.type}” isn't a shot type. Use ${TYPES.join(", ")}`);
    if (!shot.why?.trim()) say("needs a why");

    const [from, to] = shot.lines ?? [0, -1];
    const covered = lines.slice(from - 1, to);
    const seconds = shot.lines ? covered.reduce((sum, l) => sum + l.seconds, 0) : 0;
    const video = covered[0]?.video ?? last?.video ?? "Video";
    const ahead = lines[(shots.slice(i).find((s) => s.lines)?.lines?.[0] ?? 0) - 1]?.video;
    if (shot.type === "opening" && ahead !== "Video" || shot.type === "end" && video !== "Video") say("a Short has no opening or end card");
    if (shot.lines) {
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > lines.length) say(`lines ${from} to ${to} aren't in the script. It has ${lines.length}`);
      else {
        if (from > next) say(`nothing covers lines ${next} to ${from - 1}`);
        if (from < next) say(`line ${from} is already covered`);
        if (new Set(covered.map((l) => l.section)).size > 1) say("runs from one part of the script into the next");
        next = Math.max(next, to + 1);
      }
    } else if (!has(CARDS)) say("needs lines");

    let item: Checked | undefined;
    if (has(WITH_ASSET)) {
      item = review.items.find((x) => x.n === shot.asset || x.entry.file === shot.asset);
      if (!item) say(`there's no asset ${shot.asset ?? "given"} with cleared rights`);
      else {
        const isFilm = [".mp4", ".mov", ".webm", ".m4v", ".ogv", ".mpg", ".mpeg"].includes(extname(item.entry.file).toLowerCase());
        if (!item.thumb) say(`No. ${item.n} won't open`);
        if (!item.mark) say(`No. ${item.n} hasn't been looked at yet`);
        if (item.mark?.fit === "off") say(`No. ${item.n} is off topic`);
        if (isFilm !== (shot.type === "film")) say(`No. ${item.n} ${isFilm ? "is" : "isn't"} film`);
        if (!isFilm && seconds > LONGEST_STILL) say(`holds one picture for about ${Math.round(seconds)} seconds. The most is ${LONGEST_STILL}`);
        const key = `${video} ${item.entry.file}`;
        uses.set(key, (uses.get(key) ?? 0) + 1);
        if (uses.get(key) === MOST_USES + 1) say(`uses No. ${item.n} more than ${MOST_USES} times in one video`);
        if (last?.asset === item.entry.file && last.video === video) say(`uses No. ${item.n} twice in a row`);
      }
    }
    last = { asset: item?.entry.file ?? "", video };

    if (shot.map && shot.type !== "drawn-map") say("only a drawn-map has a map");
    if (shot.type === "drawn-map" && shot.text) say("a drawn map keeps its words in map, not text");
    const text = shot.type === "drawn-map" ? (shot.map?.places ? mapWords(shot.map) : []) : shot.text ?? [];
    const source = sources.find((s) => s.id === shot.source);
    if ([...(shot.focus ?? []), ...(shot.highlight ?? []), ...(shot.pins ?? []).flat()].some((x) => !(x >= 0 && x <= 1))) say("focus, highlight and pins go from 0 to 1");
    if (shot.type === "drawn-map") (shot.map ? checkMap(shot.map, video !== "Video", (words) => known.includes(plain(words))) : ["needs its map"]).forEach(say);
    if (shot.type === "map" && shot.pins?.length !== text.length) say("needs one pin for each name in text");
    if ((has(DRAWN) && shot.type !== "drawn-map" || shot.type === "map" || shot.type === "chapter") && !text.length) say("needs the words it shows");
    if (shot.source && !source) say(`${shot.source} isn't one of the concept's sources`);
    if (!has(CARDS) && !shot.source && (shot.type === "quote" || text.some((t) => numbers(t).length || /["“]/.test(t)))) say("shows a quote or number, so it needs its source id");
    for (const t of text) {
      const strange = numbers(t).filter((x) => !known_.has(x));
      if (strange.length) say(`${strange.join(", ")} isn't in the approved script or concept`);
      for (const [, quote = ""] of plain(t).matchAll(/"([^"]+)"/g)) if (!known.includes(quote)) say(`the quote “${quote}” isn't in the approved script or concept`);
    }
    if (shot.type === "quote" && text[0] && !known.includes(plain(text[0]).replace(/^"|"$/g, ""))) say("the quote's wording isn't in the approved script or concept");
    if (shot.type === "gap" && !(shot.need?.trim() && shot.search?.trim())) say("a gap needs what picture is missing and what to search for");

    const credit = item && onScreen(item.entry);
    if (item && !credit) say(`No. ${item.n} has no on-screen credit`);
    const label = [credit, source && `Source: ${source.title}`, shot.type === "drawn-map" && MAP_SOURCE, shot.map?.modern && "Modern borders"].filter(Boolean).join(" · ") || null;
    return { ...shot, ...(item && { asset: item.entry.file }), label, seconds };
  });
  if (next <= lines.length) problems.push(`Nothing covers lines ${next} to ${lines.length}`);
  return { shots: done, problems };
}

const readSaved = (file: string): Saved | null => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Saved : null);

/** Checks shots, and saves them only when they pass. With no shots given, checks the saved ones again. */
export function storyboard(root: string, slug: string, shots?: Shot[], options: Options = {}): Storyboard {
  const all = load(root, slug, options);
  const saved = readSaved(all.file);
  if (!shots && !saved) throw new Error(`${slug} has no storyboard yet`);
  const result = examine(shots ?? saved!.shots, all);
  if (!shots && saved!.script !== all.production.script.sha256) result.problems.unshift("The script has changed since this storyboard was made");
  if (shots && !result.problems.length) {
    const keep = { script: all.production.script.sha256, shots: result.shots.map(({ label: _, seconds: __, ...shot }) => shot) };
    if (putJson(all.file, keep)) writeProduction(root, slug, { ...all.production, approvals: { storyboard: null, video: null } });
  }
  const board: Storyboard = { ...result, title: all.concept.title, lines: all.lines, gaps: result.shots.filter((s) => s.type === "gap"), page: all.page };
  if (!result.problems.length) writeFileSync(all.page, boardPage(board, all.review.items));
  return board;
}

/** Records Robyn's yes to the storyboard. It has to pass its checks, with no gaps left. */
export function approveStoryboard(root: string, slug: string, said: string, options: Options = {}): void {
  if (!said.trim()) throw new Error("An approval needs Robyn's own words. Ask, and wait for the answer");
  const { problems, gaps } = storyboard(root, slug, undefined, options);
  if (problems.length) throw new Error(`The storyboard doesn't pass its checks: ${problems.join("; ")}`);
  if (gaps.length) throw new Error(`The storyboard still has ${gaps.length} gaps to fill`);
  const production = readProduction(root, slug)!;
  if (production.approvals.storyboard) throw new Error("The storyboard is already approved");
  const inputs = sha256(readFileSync(join(episodeDir(root, slug), "storyboard.json")));
  writeProduction(root, slug, { ...production, stages: { ...production.stages, storyboard: { inputs, at: today() } }, approvals: { ...production.approvals, storyboard: { said: said.trim(), date: today() } } });
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

function boardPage({ title, lines, shots, gaps }: Storyboard, items: readonly Checked[]): string {
  const sections = [...new Set(lines.map((l) => l.section))];
  const from = (i: number) => shots.slice(i).find((s) => s.lines)?.lines?.[0] ?? lines.length;
  const placed = shots.map((shot, i) => ({ shot, n: i + 1, section: lines[(shot.type === "end" ? shots.slice(0, i + 1).findLast((s) => s.lines)?.lines?.[1] ?? 1 : from(i)) - 1]!.section }));
  let at = 0;
  let video = "Video";
  return page(`Storyboard: ${title}`, html`<p>${shots.length} shots, ${gaps.length} gaps. Times are estimates until there's narration.</p>
<nav aria-label="On this page"><ul>${sections.map((s, i) => html`<li><a href="#part-${i + 1}">${s}</a></li>`)}</ul></nav>
${sections.map((s, i) => {
  const now = lines.find((l) => l.section === s)!.video;
  if (now !== video) { video = now; at = 0; }
  return html`<h2 id="part-${i + 1}">${s}</h2><ol class="grid">${placed.filter((p) => p.section === s).map(({ shot, n }) => {
    const thumb = items.find((x) => x.entry.file === shot.asset)?.thumb;
    const start = clock(at);
    at += shot.seconds;
    return html`<li>${thumb ? html`<img src="${pathToFileURL(thumb).href}" alt="${items.find((x) => x.entry.file === shot.asset)!.entry.title}" loading="lazy">` : html`<div class="blank">${shot.type === "gap" ? html`<strong>Gap:</strong> ${shot.need}` : (shot.map ? mapWords(shot.map) : shot.text)?.map((t) => html`<p>${t}</p>`) ?? shot.type}</div>`}
<h3>Shot ${n}: ${shot.type}, ${start}</h3>${shot.lines && html`<p>${lines.slice(shot.lines[0] - 1, shot.lines[1]).map((l) => l.text).join(" ")}</p>`}
${thumb && shot.text?.map((t) => html`<p><strong>On screen:</strong> ${t}</p>`)}${shot.search && html`<p><strong>Search:</strong> ${shot.search}</p>`}
<p class="soft">${shot.why}</p>${shot.map && html`<p class="soft">Map: ${[shot.map.view ?? "places"].flat().join(" to ")}</p>`}${shot.move && html`<p class="soft">Movement: ${shot.move}</p>`}${shot.label && html`<p class="soft">Label: ${shot.label}</p>`}</li>`;
  })}</ol>`;
})}`);
}
