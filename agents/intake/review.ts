import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import { html } from "../../skills/concept-collector/scripts/html.ts";
import type { AssetTerm } from "../../skills/concept-collector/scripts/schema.ts";
import { episodeDir } from "../shared/episode.ts";
import { ffmpeg } from "../shared/ffmpeg.ts";
import { page } from "../shared/page.ts";
import { putJson, readProduction, sha256 } from "../shared/production.ts";
import { readScript } from "../shared/script.ts";
import type { AssetEntry } from "./assets.ts";

export const CACHE = join(homedir(), "Library/Caches/yesterdays-everything");
/** One picture for about 20 seconds of narration. Close-ups, repeats and drawn shots cover the rest. */
const WORDS_A_PICTURE = 47;
/** The same three calls the asset-collector skill makes on its boards. */
export const FITS = { proves: "Proves the story", scene: "Sets the scene", off: "Off topic" } as const;

export interface Mark {
  fit: keyof typeof FITS;
  why: string;
  /** The asset list item it covers, only when it really shows that thing. */
  item?: string;
  /** The parts of the script it suits, such as "Chapter 2". */
  parts?: string[];
}
type Entry = AssetEntry & { width?: number; height?: number; check_before_use?: string; on_screen_credit?: string };
export interface Checked { n: number; entry: Entry; thumb: string | null; problems: string[]; mark: Mark | null }
export interface Review {
  title: string; items: Checked[]; page: string;
  wanted: { term: string; shows: string; found: number[] }[];
  /** `wanted` is about how many pictures the part needs to keep moving, b-roll included. */
  parts: { name: string; proves: number; scene: number; wanted: number }[];
  /** What stands between these pictures and a storyboard. Empty means everything is here. */
  waiting: string[];
}


/** Makes a small copy to look at, which also proves the file opens. Originals are only read. */
function thumbnail(file: string, dir: string): string | null {
  const { size, mtimeMs } = statSync(file);
  const out = join(dir, `${sha256(`${file} ${size} ${mtimeMs}`).slice(0, 16)}.png`);
  if (existsSync(out)) return out;
  const part = `${out}.part.png`;
  try {
    if (extname(file).toLowerCase() === ".pdf") execFileSync("sips", ["-s", "format", "png", "-Z", "600", file, "--out", part], { stdio: "ignore" });
    else execFileSync(ffmpeg(), ["-v", "error", "-y", "-i", file, "-vf", "scale=600:600:force_original_aspect_ratio=decrease:flags=area", "-frames:v", "1", part], { stdio: "ignore" });
    renameSync(part, out);
    return out;
  } catch { return null; }
}

function problemsWith(entry: Entry, thumb: string | null, twin: number | undefined): string[] {
  const { width = 0, height = 0 } = entry;
  return [
    !thumb && "It won't open",
    twin && `The same file as No. ${twin}`,
    width > 0 && !/\.(pdf|svg)$/i.test(entry.file) && entry.asset_type !== "Vector graphic" && width < 1920 && height < 1080 && `Small (${width}x${height}), so it can't fill the screen sharply`,
    entry.check_before_use,
  ].filter((p): p is string => !!p);
}

function readMarks(input: Record<string, Mark>, entries: readonly Entry[], terms: readonly string[], parts: readonly string[]): Record<string, Mark> {
  return Object.fromEntries(Object.entries(input).map(([n, mark]) => {
    const entry = entries[Number(n) - 1];
    if (!entry) throw new Error(`There's no No. ${n}`);
    if (!(mark.fit in FITS) || !mark.why?.trim()) throw new Error(`No. ${n} needs a fit (${Object.keys(FITS).join(", ")}) and a short why`);
    if (mark.fit === "proves" && entry.title.startsWith("Filler:")) throw new Error(`No. ${n} is filler. It can set a scene, but never prove the story`);
    if (mark.item && !terms.includes(mark.item)) throw new Error(`No. ${n}: “${mark.item}” isn't on the asset list: ${terms.join(", ")}`);
    const odd = (mark.parts ?? []).filter((p) => !parts.includes(p));
    if (odd.length) throw new Error(`No. ${n}: the script has no ${odd.join(", ")}. It has ${parts.join(", ")}`);
    return [entry.file, mark];
  }));
}

/** Checks every asset in an episode: does it open, is it big enough, does it fit the script, and what's still missing. */
export function reviewAssets(root: string, slug: string, { marks, data = join(root, "concept-data"), cache = CACHE }: { marks?: Record<string, Mark>; data?: string; cache?: string } = {}): Review {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  const here = episodeDir(root, slug);
  const { dir, concept } = findConcept(data, production.concept);
  const list = join(dir, "asset-search.json");
  const wanted = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")) as AssetTerm[] : [];
  const entries = JSON.parse(readFileSync(join(here, "rights.json"), "utf8")) as Entry[];
  const script = readScript(readFileSync(join(here, "script.md"), "utf8"));
  const parts = script.map((s) => s.heading.split(":")[0]!);
  const spoken = script.map((s) => s.sentences.reduce((n, x) => n + x.text.split(/\s+/).length, 0));

  const saved = join(here, "assets-review.json");
  const before = existsSync(saved) ? JSON.parse(readFileSync(saved, "utf8")) as Record<string, Mark> : {};
  const all = { ...before, ...(marks && readMarks(marks, entries, wanted.map((w) => w.term), parts)) };
  if (marks) putJson(saved, all);

  const out = join(cache, slug, "assets");
  mkdirSync(out, { recursive: true });
  const seen = new Map<string, number>();
  const sizes = entries.map((e) => (existsSync(join(here, e.file)) ? statSync(join(here, e.file)).size : -1));
  const items = entries.map((entry, i): Checked => {
    const file = join(here, entry.file);
    const alone = sizes[i] === -1 || sizes.filter((s) => s === sizes[i]).length === 1;
    const hash = alone ? entry.file : sha256(readFileSync(file)); // only files of the same size can match
    const twin = seen.get(hash);
    if (!twin) seen.set(hash, i + 1);
    const thumb = sizes[i] === -1 ? null : thumbnail(file, out);
    return { n: i + 1, entry, thumb, problems: problemsWith(entry, thumb, twin), mark: all[entry.file] ?? null };
  });
  const useful = items.filter((i) => i.thumb && i.mark && i.mark.fit !== "off");
  const review: Review = {
    waiting: [],
    title: concept.title, items, page: join(cache, slug, "assets.html"),
    wanted: wanted.map(({ term, shows }) => ({ term, shows, found: useful.filter((i) => i.mark!.item === term).map((i) => i.n) })),
    parts: parts.map((name, i) => {
      const of = (fit: Mark["fit"]) => useful.filter((i) => i.mark!.fit === fit && i.mark!.parts?.includes(name)).length;
      return { name, proves: of("proves"), scene: of("scene"), wanted: Math.ceil(spoken[i]! / WORDS_A_PICTURE) };
    }),
  };
  const todo = items.filter((i) => !i.mark).length;
  const missing = review.wanted.filter((w) => !w.found.length).map((w) => w.term);
  const bare = review.parts.filter((p) => !p.proves).map((p) => p.name);
  review.waiting = [todo && `${todo} not looked at yet`, missing.length && `missing from the asset list: ${missing.join(", ")}`, bare.length && `nothing proves the story in ${bare.join(", ")}`].filter((w) => typeof w === "string");
  writeFileSync(review.page, reviewPage(review));
  return review;
}

function reviewPage({ title, items, wanted, parts }: Review): string {
  const groups = [...Object.entries(FITS).map(([fit, name]) => ({ id: fit, name, of: items.filter((i) => i.mark?.fit === fit) })),
    { id: "todo", name: "Not looked at yet", of: items.filter((i) => !i.mark) }].filter((g) => g.of.length);
  const missing = wanted.filter((w) => !w.found.length);
  return page(`Asset check: ${title}`, html`<nav aria-label="On this page"><ul>${missing.length > 0 && html`<li><a href="#missing">Still missing (${missing.length})</a></li>`}${groups.map((g) => html`<li><a href="#${g.id}">${g.name} (${g.of.length})</a></li>`)}</ul></nav>
${missing.length > 0 && html`<h2 id="missing">Still missing</h2><ul>${missing.map((w) => html`<li><strong>${w.term}</strong>: ${w.shows}</li>`)}</ul>`}
<h2>Pictures for each part</h2><ul>${parts.map((p) => html`<li>${p.name}: ${p.proves} that prove it, ${p.scene} that set the scene${p.proves + p.scene < p.wanted && `. Aim for about ${p.wanted}, so it needs more b-roll`}</li>`)}</ul>
${groups.map((g) => html`<h2 id="${g.id}">${g.name} (${g.of.length})</h2><ul class="grid">${g.of.map(({ n, entry, thumb, problems, mark }) => html`<li>
${thumb ? html`<img src="${pathToFileURL(thumb).href}" alt="${entry.title}" loading="lazy">` : html`<p>No picture</p>`}
<h3>No. ${n}. ${entry.title}</h3>${mark && html`<p>${mark.why}</p>`}${mark?.parts?.length && html`<p class="soft">For: ${mark.parts.join(", ")}</p>`}
${problems.map((p) => html`<p><strong>Check:</strong> ${p}</p>`)}<p class="soft">${entry.on_screen_credit}</p></li>`)}</ul>`)}`);
}
