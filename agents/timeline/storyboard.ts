import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import type { Source } from "../../skills/concept-collector/scripts/schema.ts";
import { readJson, today } from "../../skills/concept-collector/scripts/store.ts";
import { CACHE, reviewAssets } from "../intake/review.ts";
import { onScreen } from "../metadata/credits.ts";
import { episodeDir } from "../shared/episode.ts";
import { THEME, THEMES } from "../shared/kit.ts";
import type { Look as Theme } from "../shared/kit.ts";
import { putJson, readProduction, sha256, writeProduction } from "../shared/production.ts";
import { readScript } from "../shared/script.ts";
import { SIZES, boardBody, copyOf } from "./board.ts";
import { changesBetween, checkAsked, saveEdit } from "./edits.ts";
import type { Asked } from "./edits.ts";
import { MAP_SOURCE, checkMap, mapWords } from "./geo.ts";
import type { MapPlan } from "./geo.ts";
import { LIMITS, pace, sameness } from "./pacing.ts";
import type { Look } from "./pacing.ts";

const WITH_ASSET = ["photo", "film", "document", "map"] as const;
const DRAWN = ["timeline", "comparison", "quote", "drawn-map"] as const;
const CARDS = ["opening", "chapter", "end"] as const;
export const TYPES = [...WITH_ASSET, "b-roll", ...DRAWN, ...CARDS, "gap"] as const;

type Box = [number, number, number, number];
/** One quick picture or clip in a b-roll run. */
export interface Cutaway { asset: number | string; /** Its shot size, such as WS or CU. */ size?: keyof typeof SIZES; crop?: Box; move?: string; color?: boolean; start?: number }
export const JOINS = ["dissolve", "match", "sound-first"] as const;

export interface Shot {
  type: (typeof TYPES)[number];
  /** First and last line of the script it covers. Cards don't need any. */
  lines?: [number, number];
  /** Its number in the asset check. Saved as the file, so a new asset never shifts it. */
  asset?: number | string;
  /** Its shot size, such as WS or CU. */
  size?: keyof typeof SIZES;
  /** How it moves on screen, such as "slow zoom in on the rope". */
  move?: string;
  /** The part of the picture to move toward or keep when it's cropped, from 0,0 at the top left to 1,1. */
  focus?: [number, number];
  /** Fills the frame and crops the edges. Without it, the whole picture shows. */
  fill?: boolean;
  /** Keeps a photo's color. Archive photos are black and white, so this is for museum objects. */
  color?: boolean;
  /** A close-up: the part of the picture to fill the frame with, as left, top, width and height from 0 to 1. */
  crop?: Box;
  /** A b-roll run, in order. */
  cuts?: Cutaway[];
  /** How long b-roll with no narration runs. */
  seconds?: number;
  /** How it joins the shot before it. Left out, it's a hard cut. */
  into?: (typeof JOINS)[number];
  /** A note for the editor about that transition. */
  transition?: string;
  /** Seconds of quiet before its first word, for the line that matters most. Music drops out too. */
  beat?: number;
  /** A box around part of a document: left, top, width and height, from 0 to 1. */
  highlight?: Box;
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
  /** For a gap: whether it's a place for video or an image, what's needed, and what to search for. */
  media?: "video" | "image";
  need?: string;
  search?: string;
}
export interface Line { n: number; section: string; video: string; text: string; seconds: number }
interface Saved { script: string; shots: Shot[] }
/** A shot with its label and length worked out. `labels` has one for each picture in a b-roll run. */
export type Laid = Shot & { label: string | null; labels?: (string | null)[]; seconds: number };
export interface Storyboard { title: string; lines: Line[]; shots: Laid[]; problems: string[]; notes: string[]; gaps: Shot[]; /** What changed from the last saved one. */ changes: string[]; /** What the Storyboard tab shows. */ page: string; /** Where that tab is on the site. */ tab: string; look: Theme }
interface Options { data?: string; cache?: string; /** The video's one theme. It changes here and nowhere else. */ look?: Theme; /** Set when Robyn asked for the change. */ asked?: Asked }

// Starting points from the build plan. Robyn can change them after the first video.
const WORDS_A_MINUTE = 140;
const MOST_USES = 3;
const RUN = { least: 2, most: 6 };
/** B-roll with no narration: long enough to breathe, short enough not to stall. */
const BREATHER = { least: 3, most: 8 };
/** A close-up has to keep at least this much real detail across. */
const CLOSE_UP_PIXELS = 900;
export const FILM = [".mp4", ".mov", ".webm", ".m4v", ".ogv", ".mpg", ".mpeg"];

/** Every picture a storyboard shows, with how it shows it. */
export const pictured = (shots: readonly Shot[]): (Cutaway & { type: string })[] => shots.flatMap((s) => (s.type === "b-roll" ? (s.cuts ?? []).map((c) => ({ type: "b-roll", ...c })) : s.asset === undefined ? [] : [{ ...s, asset: s.asset }]));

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
  return { production, here, script, concept, sources, known, review, lines: numberLines(script), file: join(here, "storyboard.json"), page: join(here, "board/page.html") };
}
type Loaded = ReturnType<typeof load>;

/** Everything wrong with a list of shots. Labels and lengths are worked out here, never typed in. */
function examine(shots: readonly Shot[], { lines, review, known, sources }: Loaded): Pick<Storyboard, "shots" | "problems"> {
  const problems: string[] = [];
  const known_ = new Set(numbers(known));
  const uses = new Map<string, number>();
  const looks = new Map<string, Look[]>();
  let next = 1;
  let last: { asset: string; crop: string; video: string } | null = null;
  const done = shots.map((shot, i): Laid => {
    const say = (problem: string) => problems.push(`Shot ${i + 1}: ${problem}`);
    const has = (list: readonly string[]) => list.includes(shot.type);
    const bad = !(TYPES as readonly string[]).includes(shot.type);
    if (bad) say(`“${shot.type}” isn't a shot type. Use ${TYPES.join(", ")}`);
    if (!shot.why?.trim()) say("needs a why");

    const [from, to] = shot.lines ?? [0, -1];
    const covered = lines.slice(from - 1, to);
    const breather = shot.type === "b-roll" && !shot.lines;
    const seconds = shot.lines ? covered.reduce((sum, l) => sum + l.seconds, 0) + (shot.beat ?? 0) : breather ? shot.seconds ?? 0 : 0;
    const video = covered[0]?.video ?? last?.video ?? "Video";
    const ahead = lines[(shots.slice(i).find((s) => s.lines)?.lines?.[0] ?? 0) - 1]?.video;
    if (shot.type === "opening" && ahead !== "Video" || shot.type === "end" && video !== "Video") say("a Short has no opening or end card");
    if (shot.type === "opening" && next === 1) say("the opening film plays after the cold open, so start with the story");
    if (shot.lines) {
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > lines.length) say(`lines ${from} to ${to} aren't in the script. It has ${lines.length}`);
      else {
        if (from > next) say(`nothing covers lines ${next} to ${from - 1}`);
        if (from < next) say(`line ${from} is already covered`);
        if (new Set(covered.map((l) => l.section)).size > 1) say("runs from one part of the script into the next");
        next = Math.max(next, to + 1);
      }
      if (shot.seconds !== undefined) say("its length comes from its lines, so leave out seconds");
    } else if (breather) {
      if (!(seconds >= BREATHER.least && seconds <= BREATHER.most)) say(`b-roll with no narration needs seconds, from ${BREATHER.least} to ${BREATHER.most}`);
      if (ahead !== "Video") say("b-roll with no narration goes before a line of the main video");
      if (next === 1) say("the video starts with the story, not b-roll");
    } else if (!has(CARDS)) say("needs lines");

    const run = shot.type === "b-roll";
    if (run && !((shot.cuts?.length ?? 0) >= RUN.least && shot.cuts!.length <= RUN.most)) say(`b-roll needs ${RUN.least} to ${RUN.most} cuts`);
    if (!run && shot.cuts) say("only b-roll has cuts");
    const shown: Cutaway[] = run ? shot.cuts ?? [] : has(WITH_ASSET) ? [{ ...shot, asset: shot.asset ?? "" }] : [];
    const each = run && shown.length ? seconds / shown.length : seconds;
    if (run && shown.length && seconds && each < LIMITS.cut) say(`shows each picture for ${each.toFixed(1)} seconds. The least is ${LIMITS.cut}`);
    const items = shown.map((cut) => {
      const item = review.items.find((x) => x.n === cut.asset || x.entry.file === cut.asset);
      if (!item) { say(`there's no asset ${cut.asset || "given"} with cleared rights`); return undefined; }
      const isFilm = FILM.includes(extname(item.entry.file).toLowerCase());
      if (!item.thumb) say(`No. ${item.n} won't open`);
      if (!item.mark) say(`No. ${item.n} hasn't been looked at yet`);
      if (item.mark?.fit === "off") say(`No. ${item.n} is off topic`);
      if (!run && isFilm !== (shot.type === "film")) say(`No. ${item.n} ${isFilm ? "is" : "isn't"} film`);
      const crop = cut.crop?.join() ?? "";
      if (cut.crop) {
        const [x, y, w, h] = cut.crop;
        if (cut.crop.length !== 4 || !(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.001 && y + h <= 1.001)) say("crop is left, top, width and height from 0 to 1, inside the picture");
        if (isFilm || shot.type === "map" || shot.highlight) say("only a photo or document with no highlight can be a close-up");
        if (item.entry.width && item.entry.width * w < CLOSE_UP_PIXELS) say(`this close-up of No. ${item.n} is only ${Math.round(item.entry.width * w)} pixels wide, so it would look soft. It needs ${CLOSE_UP_PIXELS}`);
      }
      const key = `${video} ${item.entry.file} ${crop && "close-up"}`;
      uses.set(key, (uses.get(key) ?? 0) + 1);
      if (uses.get(key) === MOST_USES + 1) say(`uses No. ${item.n} more than ${MOST_USES} times in one video`);
      if (last?.asset === item.entry.file && last.video === video && last.crop === crop) say(`uses No. ${item.n} twice in a row`);
      last = { asset: item.entry.file, crop, video };
      return item;
    });
    const item = run ? undefined : items[0];
    if (!shown.length) last = { asset: "", crop: "", video };
    if (from === 1 && shot.type !== "gap" && items[0]?.mark?.fit !== "proves") say("the video opens here, so start on a picture that proves the story");

    const before = shots[i - 1];
    if (shot.into) {
      if (!(JOINS as readonly string[]).includes(shot.into)) say(`into is ${JOINS.join(", ")}, or left out for a hard cut`);
      const same = before?.lines && shot.lines && lines[before.lines[1] - 1]?.video === video;
      if (!same) say(`${shot.into} joins two shots with narration, so it can't come right after a card or start a video`);
      else if (shot.into === "dissolve" && lines[before.lines![1] - 1]?.section !== covered[0]?.section) say("a dissolve stays inside one part of the script");
      if (shot.into === "match" && !(shot.crop && before?.crop)) say("a match cut needs a crop on both shots, so their shapes line up");
      if (shot.into === "sound-first" && shot.beat) say("it can't have quiet before it and sound that starts early");
    }
    if (shot.beat !== undefined && !(shot.beat >= 0.3 && shot.beat <= 2 && shot.lines && shots.slice(0, i).some((s) => s.lines && lines[s.lines[0] - 1]?.video === video))) say("beat is 0.3 to 2 seconds of quiet before a line, and never the first one");

    if (shot.map && shot.type !== "drawn-map") say("only a drawn-map has a map");
    if (shot.type === "drawn-map" && shot.text) say("a drawn map keeps its words in map, not text");
    const text = shot.type === "drawn-map" ? (shot.map?.places ? mapWords(shot.map) : []) : shot.text ?? [];
    const source = sources.find((s) => s.id === shot.source);
    if ([...(shot.focus ?? []), ...(shot.highlight ?? []), ...(shot.pins ?? []).flat()].some((x) => !(x >= 0 && x <= 1))) say("focus, highlight and pins go from 0 to 1");
    if (shot.type === "drawn-map") (shot.map ? checkMap(shot.map, video !== "Video", (words) => known.includes(plain(words))) : ["needs its map"]).forEach(say);
    if (shot.type === "map" && shot.pins?.length !== text.length) say("needs one pin for each name in text");
    if ((has(DRAWN) && shot.type !== "drawn-map" || shot.type === "map" || shot.type === "chapter") && !text.length) say("needs the words it shows");
    if (shot.source && !source) say(`${shot.source} isn't one of the concept's sources`);
    if (!has(CARDS) && !run && !shot.source && (shot.type === "quote" || text.some((t) => numbers(t).length || /["“]/.test(t)))) say("shows a quote or number, so it needs its source id");
    for (const t of text) {
      const strange = numbers(t).filter((x) => !known_.has(x));
      if (strange.length) say(`${strange.join(", ")} isn't in the approved script or concept`);
      for (const [, quote = ""] of plain(t).matchAll(/"([^"]+)"/g)) if (!known.includes(quote)) say(`the quote “${quote}” isn't in the approved script or concept`);
    }
    if (shot.type === "quote" && text[0] && !known.includes(plain(text[0]).replace(/^"|"$/g, ""))) say("the quote's wording isn't in the approved script or concept");
    if (shot.type === "gap" && !(shot.need?.trim() && shot.search?.trim())) say("a gap needs what picture is missing and what to search for");
    if (shot.type === "gap" && shot.media !== "video" && shot.media !== "image") say("a gap needs media: video or image");
    for (const { size } of [shot, ...(shot.cuts ?? [])]) if (size && !Object.hasOwn(SIZES, size)) say(`“${size}” isn't a shot size. Use ${Object.keys(SIZES).join(", ")}`);

    const credit = items.map((x) => x && onScreen(x.entry));
    items.forEach((x, k) => { if (x && !credit[k]) say(`No. ${x.n} has no on-screen credit`); });
    const label = [...new Set(credit), source && `Source: ${source.title}`, shot.type === "drawn-map" && MAP_SOURCE, shot.map?.modern && "Modern borders"].filter(Boolean).join(" · ") || null;
    const words = text.join(" ").split(/\s+/).filter(Boolean).length;
    const base = { shot: i + 1, seconds: each, words: run ? 0 : words, card: has(CARDS) || shot.type === "gap" };
    const list = looks.get(video) ?? looks.set(video, []).get(video)!;
    if (shown.length) shown.forEach((cut, k) => list.push({ ...base, key: `${items[k]?.entry.file} ${cut.crop ?? ""}`, still: !FILM.includes(extname(items[k]?.entry.file ?? "").toLowerCase()) }));
    else list.push({ ...base, key: `shot ${i}`, still: false, ...(shot.map && { map: shot.map.places?.length ?? 0 }) });
    return {
      ...shot, ...(item && { asset: item.entry.file }), label, seconds,
      ...(run && { cuts: shown.map((cut, k) => ({ ...cut, asset: items[k]?.entry.file ?? cut.asset })), labels: credit.map((c) => c ?? null) }),
    };
  });
  for (const list of looks.values()) problems.push(...pace(list));
  if (next <= lines.length) problems.push(`Nothing covers lines ${next} to ${lines.length}`);
  return { shots: done, problems };
}

const readSaved = (file: string): Saved | null => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Saved : null);

/** Checks shots, and saves them only when they pass. With no shots given, checks the saved ones again. */
export function storyboard(root: string, slug: string, shots?: Shot[], options: Options = {}): Storyboard {
  const all = load(root, slug, options);
  if (options.look && !Object.hasOwn(THEMES, options.look)) throw new Error(`The themes are ${Object.keys(THEMES).join(", ")}`);
  if (options.asked) checkAsked(root, options.asked);
  const look = options.look ?? all.production.look ?? THEME;
  const saved = readSaved(all.file);
  if (!shots && !saved) throw new Error(`${slug} has no storyboard yet`);
  const result = examine(shots ?? saved!.shots, all);
  if (!shots && saved!.script !== all.production.script.sha256) result.problems.unshift("The script has changed since this storyboard was made");
  let changes: string[] = [];
  if (shots && !result.problems.length) {
    const keep = { script: all.production.script.sha256, shots: result.shots.map(({ label: _, labels: __, seconds, ...shot }): Shot => (shot.type === "b-roll" && !shot.lines ? { ...shot, seconds } : shot)) };
    if (saved) changes = changesBetween(saved.shots, keep.shots, (file) => all.review.items.find((i) => i.entry.file === file)?.entry.title ?? file);
    if (putJson(all.file, keep)) all.production.approvals = { storyboard: null, video: null };
  }
  if (!result.problems.length && look !== (all.production.look ?? THEME)) changes.push(`Theme: from ${THEMES[all.production.look ?? THEME]} to ${THEMES[look]}`);
  // Robyn approves the shots and the theme together.
  if (!result.problems.length && look !== all.production.look && (shots || options.look)) Object.assign(all.production, { look, approvals: { storyboard: null, video: null } });
  if (!result.problems.length) writeProduction(root, slug, all.production);
  const { cues } = existsSync(join(all.here, "sound.json")) ? readJson<{ cues: { line: number; track: string | null }[] }>(all.here, "sound.json") : { cues: [] };
  const board: Storyboard = { ...result, notes: sameness(root, slug, result.shots), title: all.concept.title, lines: all.lines, gaps: result.shots.filter((s) => s.type === "gap"), changes, page: all.page, tab: `${all.concept.site}/storyboard.html`, look };
  if (!result.problems.length) {
    // Made again each time, so it never keeps a picture the storyboard has dropped.
    rmSync(dirname(all.page), { recursive: true, force: true });
    mkdirSync(dirname(all.page), { recursive: true });
    const shown = new Set(pictured(result.shots).map((p) => p.asset));
    for (const item of all.review.items) if (item.thumb && shown.has(item.entry.file)) copyFileSync(item.thumb, join(all.here, copyOf(item)));
    writeFileSync(all.page, boardBody(board, all.review.items, look, cues).text);
    if (options.asked) saveEdit(root, slug, options.asked, changes);
  }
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
  writeProduction(root, slug, { ...production, stages: { ...production.stages, storyboard: { inputs, at: today() } }, ready: { ...production.ready, storyboard: undefined }, approvals: { ...production.approvals, storyboard: { said: said.trim(), date: today() } } });
}
