import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import type { Source } from "../../skills/concept-collector/scripts/schema.ts";
import { readJson } from "../../skills/concept-collector/scripts/store.ts";
import type { AssetEntry } from "../intake/assets.ts";
import { episodeDir } from "../shared/episode.ts";
import { put, readProduction } from "../shared/production.ts";
import { readScript } from "../shared/script.ts";
import { FILM, numberLines, pictured } from "../timeline/storyboard.ts";
import type { Shot } from "../timeline/storyboard.ts";
import { MAP_CREDIT } from "../timeline/geo.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";

/** YouTube's limit for a description, in bytes. It also refuses < and >. https://developers.google.com/youtube/v3/docs/videos */
export const MOST_BYTES = 5000;

export type Credited = AssetEntry & { creator?: string; date?: string; collection?: string; source_url?: string; on_screen_credit?: string };

/** The Creative Commons license in some rights wording, with its link, or null when there isn't one. */
export function license(rights: string): { name: string; url: string | null } | null {
  const found = /(?:\bcc|creative commons)[\s-]*(?:by|attribution)([\s-]*(?:sa\b|share[\s-]?alike))?[^\d]{0,15}(\d\.\d)?/i.exec(rights)
    ?? /creativecommons\.org\/licenses\/by(-sa)?\/(\d\.\d)/i.exec(rights);
  if (!found) return null;
  const [, alike, version] = found;
  return { name: `CC BY${alike ? "-SA" : ""}${version ? ` ${version}` : ""}`, url: version ? `https://creativecommons.org/licenses/by${alike ? "-sa" : ""}/${version}/` : null };
}

/** The credit shown on screen. Creative Commons work always names its creator and license. */
export function onScreen(entry: Credited): string | null {
  if (entry.ai_generated) return "AI reconstruction";
  const cc = license(entry.rights_statement);
  if (!entry.on_screen_credit || !cc) return entry.on_screen_credit ?? null;
  return [entry.on_screen_credit, entry.creator && !entry.on_screen_credit.includes(entry.creator) && entry.creator, cc.name].filter(Boolean).join(", ");
}

const clean = (text: string) => text.replaceAll("<", "‹").replaceAll(">", "›");
const bytes = (text: string) => Buffer.byteLength(text, "utf8");

const stamp = (s: number, hours: boolean) => [...(hours ? [Math.floor(s / 3600)] : []), Math.floor((hours ? s % 3600 : s) / 60), Math.floor(s % 60)].map((n) => String(n).padStart(2, "0")).join(":");

/** Puts the real times on the description's chapter list. YouTube needs three or more, from 0:00, each at least 10 seconds. */
export function fillChapters(text: string, video: Pick<VideoTimeline, "chapters" | "frames">): { text: string; problems: string[] } {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => /^chapters:?$/i.test(l.trim())) + 1;
  if (!start) return { text, problems: ["The description has no chapter list"] };
  const end = lines.findIndex((l, i) => i >= start && !l.trim());
  const list = lines.slice(start, end < 0 ? undefined : end);
  if (list.length !== video.chapters.length) return { text, problems: [`The description lists ${list.length} chapters and the script has ${video.chapters.length} parts: ${video.chapters.map((c) => c.name).join(", ")}`] };
  const length = video.frames / 30;
  const problems = list.length < 3 ? ["YouTube only shows chapters when there are three or more"] : [];
  const done = video.chapters.map(({ at }, i) => {
    const name = list[i]!.replace(/^\s*(\[[^\]]*\]|[\d:]+)\s*/, "");
    if ((video.chapters[i + 1]?.at ?? length) - at < 10) problems.push(`“${name}” is under 10 seconds, so YouTube won't show any chapters`);
    return `${stamp(i ? at : 0, length >= 3600)} ${name}`;
  });
  return { text: [...lines.slice(0, start), ...done, ...(end < 0 ? [] : lines.slice(end))].join("\n"), problems };
}

/** The first two lines are all most people see, so they have to say what the viewer gets. */
function openingLines(text: string): string[] {
  const [first = "", second = ""] = text.split("\n").filter((l) => l.trim());
  return [
    /^(in this (video|episode)|welcome|hi\b|hello|hey|today we)/i.test(first) && "The description opens with a greeting or “in this video”. Its first line should say what the viewer gets",
    (!second || /^(chapters|sources|https?:)/i.test(second)) && "The description needs a second line about the story before its lists",
  ].filter((p) => typeof p === "string");
}

/** One full credit: title, creator, date, collection, license or rights, link. */
function line(entry: Credited, changes: readonly string[]): string {
  const cc = license(entry.rights_statement);
  const title = entry.title.replace(/^Filler:\s*/, "").split(/,\s*/).slice(0, entry.title.startsWith("Filler:") ? 4 : undefined).join(", ");
  const rights = entry.ai_generated ? "AI-made image" : cc ? `${cc.name}${cc.url ? ` (${cc.url})` : ""}${changes.length ? `, ${changes.join(", ")}` : ""}` : entry.rights_statement.replace(/\s+/g, " ").slice(0, 160);
  return [title, entry.creator, entry.date, entry.collection, rights, entry.source_url].filter(Boolean).map((p) => String(p).replace(/\.$/, "")).join(". ");
}

export interface Credits { description: string;
  /** Sources and picture credits for each Short's own description. */
  shorts: Record<string, string>;
  synthetic: boolean; bytes: number; required: number; others: number; shortened: boolean; problems: string[]; files: string[] }

/** Builds the YouTube description from the approved one, with every source and every asset the storyboard uses. */
export function credits(root: string, slug: string, { data = join(root, "concept-data") }: { data?: string } = {}): Credits {
  const production = readProduction(root, slug);
  const here = episodeDir(root, slug);
  if (!production || !existsSync(join(here, "storyboard.json"))) throw new Error("Credits come from the pictures the storyboard uses, so make the storyboard first");
  const { shots } = readJson<{ shots: Shot[] }>(here, "storyboard.json");
  const shown = pictured(shots);
  const read = <T>(file: string, none: T): T => (existsSync(join(here, file)) ? readJson<T>(here, file) : none);
  const thumbs = read<{ asset: string }[]>("thumbs/options.json", []);
  const { cues } = read<{ cues: { line: number; track: string | null; entry?: Credited }[] }>("sound.json", { cues: [] });
  const script = readFileSync(join(here, "script.md"), "utf8");
  const music = [...new Map(cues.flatMap((c) => (c.entry ? [[c.entry.file, c.entry] as const] : []))).values()];
  const { concept } = findConcept(data, production.concept);
  const original = concept.sections.description?.text;
  if (!original) throw new Error("The concept has no description. That's a job for concept-collector");

  const problems: string[] = [];
  // Chapter times are only known once the finished video has passed its checks.
  const built = production.stages.render && existsSync(join(here, "timeline.json")) ? readJson<VideoTimeline[]>(here, "timeline.json")[0] : undefined;
  const filled = built ? fillChapters(original, built) : { text: original, problems: [] };
  problems.push(...openingLines(original), ...filled.problems);
  const approved = filled.text;
  const used = readJson<Credited[]>(here, "rights.json").filter((e) => [...shown, ...thumbs].some((s) => s.asset === e.file));
  /** A Creative Commons license asks for changes to be named. */
  const changes = (entry: Credited) => {
    const mine = shown.filter((s) => s.asset === entry.file);
    return [mine.some((s) => s.crop) && "cropped", mine.some((s) => s.move || s.type === "b-roll") && "panned and zoomed",
      mine.some((s) => (s.type === "photo" || s.type === "b-roll") && !s.color) && !FILM.includes(extname(entry.file).toLowerCase()) && "shown in black and white"].filter((c) => typeof c === "string");
  };
  const lines = [...used, ...music].map((entry) => ({ entry, cc: license(entry.rights_statement), text: music.includes(entry) ? `Music: ${line(entry, [])}` : line(entry, changes(entry)) }));
  for (const { entry, cc } of lines) {
    if (cc && !entry.creator) problems.push(`${entry.title}: ${cc.name} needs the creator's name`);
    if (cc && !cc.url) problems.push(`${entry.title}: the license version is missing, so it can't be linked`);
    if (!entry.source_url) problems.push(`${entry.title}: no link to where it came from`);
  }
  const cited = new Set(script.match(/\bS\d+(?=\])/g));
  for (const s of readJson<Source[]>(data, "sources.json")) if (cited.has(s.id) && !approved.includes(s.url)) problems.push(`The script uses ${s.id} (${s.title}), but the description doesn't list it`);
  const blanks = approved.match(/\[[^\]\n]+\]/g);
  if (blanks) problems.push(`Still to fill in: ${[...new Set(blanks)].join(", ")}`);

  const required = lines.filter((l) => l.cc).map((l) => l.text);
  const rest = lines.filter((l) => !l.cc);
  const place = (block: string) => {
    const at = approved.search(/^About this video:/m);
    return clean(at < 0 ? `${approved.trimEnd()}\n\n${block}\n` : `${approved.slice(0, at)}${block}\n\n${approved.slice(at)}`.trimEnd() + "\n");
  };
  const heading = music.length ? "Image, film and music credits" : "Image and film credits";
  const maps = shots.some((s) => s.type === "drawn-map") ? [MAP_CREDIT] : [];
  let description = lines.length || maps.length ? place([heading, ...required, ...rest.map((l) => l.text), ...maps].join("\n")) : clean(approved);
  const shortened = bytes(description) > MOST_BYTES;
  if (shortened) {
    // Licensed work keeps its full credit. The rest is named by collection, and listed in full in credits.md.
    const groups = [...new Set(rest.map((l) => (l.entry.collection ?? "Unknown").split(",")[0]!))];
    description = place([heading, ...required, groups.length && `Also from: ${groups.join(", ")}`, ...maps].filter(Boolean).join("\n"));
    if (bytes(description) > MOST_BYTES) problems.push(`The description is ${bytes(description)} bytes and YouTube allows ${MOST_BYTES}. Ask Robyn what to shorten. Never drop a source or a licensed credit`);
  }
  put(join(here, "description.txt"), description);
  put(join(here, "credits.md"), [`# Credits: ${concept.title}`, "## Must be credited", ...(required.length ? required.map((t) => `- ${t}`) : ["- None"]), "## Also used", ...(rest.length || maps.length ? [...rest.map((l) => l.text), ...maps].map((t) => `- ${t}`) : ["- None"])].join("\n") + "\n");
  const own = numberLines(script);
  const videoOf = (s: Shot) => own[(s.lines?.[0] ?? 0) - 1]?.video;
  const shorts = Object.fromEntries(readScript(script).filter((s) => /^Short \d/.test(s.heading)).map((part) => {
    const here_ = shots.filter((s) => videoOf(s) === part.heading);
    const files = new Set(pictured(here_).map((p) => p.asset));
    const tracks = new Set(cues.filter((c) => own[c.line - 1]?.video === part.heading).map((c) => c.track));
    const ids = new Set(part.sentences.flatMap((s) => s.sources));
    const listed = readJson<Source[]>(data, "sources.json").filter((s) => ids.has(s.id)).map((s) => `${s.title}: ${s.url}`);
    const made = [...lines.filter((l) => files.has(l.entry.file) || tracks.has(l.entry.file)).map((l) => l.text), ...(here_.some((s) => s.type === "drawn-map") ? [MAP_CREDIT] : [])];
    return [part.heading, clean([...(listed.length ? ["Sources", ...listed, ""] : []), ...(made.length ? [heading, ...made] : [])].join("\n").trim())];
  }));
  return { description, shorts, synthetic: used.some((e) => e.ai_generated), bytes: bytes(description), required: required.length, others: rest.length, shortened, problems, files: [join(here, "description.txt"), join(here, "credits.md")] };
}
