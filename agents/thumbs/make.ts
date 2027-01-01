import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import { html } from "../../skills/concept-collector/scripts/html.ts";
import { readJson } from "../../skills/concept-collector/scripts/store.ts";
import type { Playlist } from "../../skills/concept-collector/scripts/schema.ts";
import { CACHE, reviewAssets } from "../intake/review.ts";
import { KIT } from "../render/index.ts";
import { probe } from "../render/check.ts";
import { episodeDir } from "../shared/episode.ts";
import { page } from "../shared/page.ts";
import { putJson, readProduction } from "../shared/production.ts";
import { lookFor } from "../timeline/timeline.ts";
import type { Look } from "../timeline/timeline.ts";

/** The thumbnail tools live outside the repo, in their own Python folder. */
const PYTHON = join(homedir(), "Library/Application Support/yesterdays-everything/thumbnails/venv/bin/python");
const MOST_WORDS = 4;

export interface Option {
  asset: number | string;
  /** The big word, and the smaller words beside it. */
  word: string; small?: string;
  /** For an object with a clear background, standing in front of the word. */
  cutout?: boolean;
  /** Which part of a photo to keep: 0 is the top, 1 the bottom. */
  photoY?: number;
  seed?: number;
  why: string;
}
export interface Saved extends Option { asset: string; file: string }
export interface Job { look: Look; node: string; thumbs: { picture: string; cutout: boolean; photoY: number; word: string; small: string; seed: number; out: string }[] }
interface Options { data?: string; cache?: string; kit?: string; look?: Look; draw?: (kit: string, job: Job) => void }

function python(kit: string, job: Job): void {
  const program = process.env.THUMBS_PYTHON ?? PYTHON;
  if (!existsSync(program)) throw new Error(`The thumbnail tools aren't at ${program}. references/maintaining.md says how to set them up`);
  const dir = mkdtempSync(join(tmpdir(), "thumbs-"));
  try {
    writeFileSync(join(dir, "job.json"), JSON.stringify(job));
    const { status, stderr } = spawnSync(program, ["-I", join(import.meta.dirname, "draw.py"), kit, join(dir, "job.json")], { encoding: "utf8" });
    if (status !== 0) throw new Error(`The brand kit couldn't draw the thumbnails: ${stderr.trim().split("\n").at(-1)}`);
  } finally { rmSync(dir, { recursive: true }); }
}

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Makes three thumbnails to choose from, and a page that shows them the way viewers see them. */
export function makeThumbs(root: string, slug: string, options: readonly Option[], { data = join(root, "concept-data"), cache = CACHE, kit = KIT, look: asked, draw = python }: Options = {}): { files: string[]; page: string } {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  const { concept } = findConcept(data, production.concept);
  const playlist = readJson<Playlist[]>(data, "playlists.json").find((p) => p.id === concept.playlist)?.name ?? "";
  const look = asked ?? production.look ?? lookFor(playlist);
  if (!look) throw new Error(`The brand kit has no look for ${playlist} yet. Ask Robyn to pick navy, torn or press, then add --look`);
  const here = episodeDir(root, slug);
  const { items } = reviewAssets(root, slug, { data, cache });
  const title = new Set(words(production.titles?.main ?? concept.title));
  const problems: string[] = [];
  if (options.length !== 3) problems.push("Make three options, so YouTube can test them");
  const made = options.map((o, i): Saved => {
    const say = (p: string) => problems.push(`Option ${i + 1}: ${p}`);
    const item = items.find((x) => x.n === o.asset || x.entry.file === o.asset);
    const text = words(`${o.small ?? ""} ${o.word}`);
    if (!o.why?.trim()) say("needs a why");
    if (!o.word?.trim()) say("needs a word");
    if (text.length > MOST_WORDS) say(`has ${text.length} words. The most is ${MOST_WORDS}`);
    if (text.length && text.every((w) => title.has(w))) say("only repeats the title. Say something the title doesn't");
    if (o.photoY !== undefined && !(o.photoY >= 0 && o.photoY <= 1)) say("photoY goes from 0 to 1");
    if (!item) say(`there's no asset ${o.asset} with cleared rights`);
    else {
      const file = join(here, item.entry.file);
      if (item.mark?.fit !== "proves") say(`No. ${item.n} doesn't prove the story, and a thumbnail is a promise`);
      if (item.entry.ai_generated) say(`No. ${item.n} is AI-made. Thumbnails use real pictures`);
      if (![".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"].includes(extname(file).toLowerCase())) say(`No. ${item.n} isn't a photo`);
      else if (o.cutout && !probe(file).clear) say(`No. ${item.n} has no clear background, so it can't stand in front of the word`);
    }
    return { ...o, asset: item?.entry.file ?? String(o.asset), file: `thumbs/option-${i + 1}.jpg` };
  });
  made.forEach((a, i) => made.slice(0, i).forEach((b, j) => {
    if (a.asset === b.asset) problems.push(`Options ${j + 1} and ${i + 1} use the same picture. Small changes usually end in a tie, so make them clearly different`);
    if (words(`${a.small ?? ""} ${a.word}`).join() === words(`${b.small ?? ""} ${b.word}`).join()) problems.push(`Options ${j + 1} and ${i + 1} use the same words`);
  }));
  if (problems.length) throw new Error(problems.join("\n"));

  mkdirSync(join(here, "thumbs"), { recursive: true });
  draw(kit, { look, node: process.execPath, thumbs: made.map((o, i) => ({ picture: join(here, o.asset), cutout: !!o.cutout, photoY: o.photoY ?? 0.5, word: o.word, small: o.small ?? "", seed: o.seed ?? i + 1, out: join(here, o.file) })) });
  const files = made.map((o) => join(here, o.file));
  for (const f of files) {
    const { width, height } = probe(f);
    if (width !== 1280 || height !== 720) throw new Error(`${f} is ${width}x${height}, not 1280x720`);
  }
  putJson(join(here, "thumbs/options.json"), made);
  const sheet = join(cache, slug, "thumbs.html");
  writeFileSync(sheet, preview(production.titles?.main ?? concept.title, made, files));
  return { files, page: sheet };
}

/** Each option full size, at phone size and in gray, with a stand-in for the running time YouTube puts in the corner. */
const preview = (title: string, made: readonly Saved[], files: readonly string[]) => page(`Thumbnails: ${title}`, html`<style>.thumb{position:relative;display:inline-block;max-width:100%}.thumb img{display:block;width:100%;height:auto}.thumb span{position:absolute;right:4px;bottom:4px;background:#000;color:#fff;font-size:12px;line-height:1;padding:3px 4px}.small{width:168px}.gray img{filter:grayscale(1)}.sizes{display:flex;flex-wrap:wrap;gap:16px;align-items:end}</style>
${made.map((o, i) => { const src = pathToFileURL(files[i]!).href; const alt = `${o.small ?? ""} ${o.word}`.trim(); return html`<h2>Option ${i + 1}</h2><p>${o.why}</p><div class="sizes">
<div class="thumb" style="width:640px"><img src="${src}" alt="${alt}"><span>24:00</span></div>
<div class="thumb small"><img src="${src}" alt="${alt}, phone size"><span>24:00</span></div>
<div class="thumb small gray"><img src="${src}" alt="${alt}, in gray"><span>24:00</span></div></div><p class="soft">${title}</p>`; })}`);
