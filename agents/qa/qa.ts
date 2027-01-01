import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FPS } from "../../render/src/types.ts";
import type { Caption, Clip } from "../../render/src/types.ts";
import { CACHE } from "../intake/review.ts";
import { checkVideo } from "../render/check.ts";
import { fileName, filesHash, madeFrom } from "../render/index.ts";
import { episodeDir } from "../shared/episode.ts";
import { ffmpeg } from "../shared/ffmpeg.ts";
import { readProduction } from "../shared/production.ts";
import { readTimings, slowSpots } from "../timeline/timeline.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";

/** Captions faster than this are hard to keep up with, and shorter than this flash by. */
export const READING = { letters: 20, least: 0.7 };
/** A clip longer than this gets a second frame, so a late change isn't missed. */
const LONG = 8;
const PER_SHEET = 6;

export interface Frame { clip: number; type: Clip["type"]; section: string; at: number; file: string; sheet: string; labels: string[]; text: string[]; caption: string }
export interface Watched { name: string; file: string; seconds: number; draft: boolean; sheets: string[]; frames: Frame[]; problems: string[]; look: string[] }

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
export const stamp = clock;

/** Captions a viewer would struggle with. */
export function captionProblems(captions: readonly Caption[], frames: number): string[] {
  return captions.flatMap((c, i) => {
    const seconds = (c.to - c.from) / FPS;
    const say = (text: string) => `Caption at ${clock(c.from / FPS)}, “${c.text}”: ${text}`;
    const next = captions[i + 1];
    return [
      seconds < READING.least && say(`is up for ${seconds.toFixed(1)} seconds`),
      seconds >= READING.least && c.text.length / seconds > READING.letters && say(`runs at ${Math.round(c.text.length / seconds)} letters a second. ${READING.letters} is the most people read comfortably`),
      next && next.from < c.to && say("overlaps the next one"),
      c.to > frames && say("runs past the end of the video"),
    ].filter((p): p is string => typeof p === "string");
  });
}

/** Pictures with no credit on screen. */
export const unlabeled = (video: VideoTimeline): string[] => video.clips.flatMap((c, i) =>
  ((c.picture || c.film) && !["opening", "chapter", "end"].includes(c.type) && !c.labels.length ? [`Clip ${i + 1} at ${clock(c.from / FPS)} (${c.type}) has no credit or label`] : []));

const moments = (c: Clip) => (c.frames / FPS > LONG ? [0.25, 0.75] : [0.6]).map((share) => (c.from + Math.floor(c.frames * share)) / FPS);

/** Runs every measurable check on the finished files, then takes frames from them to look at. Changes nothing in the episode. */
export function watch(root: string, slug: string, { cache = CACHE }: { cache?: string } = {}): Watched[] {
  const here = episodeDir(root, slug);
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started, so there's no video to check`);
  if (!existsSync(join(here, "timeline.json"))) throw new Error(`${slug} has no finished video yet. Run videos render first`);
  const videos = JSON.parse(readFileSync(join(here, "timeline.json"), "utf8")) as VideoTimeline[];
  const files = videos.map((v) => join(here, `render${fileName(v.name)}.mp4`));
  const gone = files.filter((f) => !existsSync(f));
  if (gone.length) throw new Error(`These files are missing: ${gone.join(", ")}`);
  const timings = readTimings(here);
  const stale = [
    production.stages.render?.inputs !== filesHash(files) && "The video files aren't the ones that passed their build checks",
    production.stages.madeFrom?.inputs !== madeFrom(here) && "The storyboard, voice or music has changed since this was built",
  ].filter((p): p is string => typeof p === "string");

  const out = join(cache, slug, "qa");
  rmSync(out, { recursive: true, force: true });
  return videos.map((video, v) => {
    const file = files[v]!;
    const dir = join(out, video.name.toLowerCase().replace(" ", "-"));
    mkdirSync(dir, { recursive: true });
    const tall = video.height > video.width;
    const frames: Frame[] = video.clips.flatMap((c, i) => moments(c).map((at) => ({
      clip: i + 1, type: c.type, section: c.section, at, file: "", sheet: "", labels: c.labels.map((l) => l.text), text: [...c.text, ...(c.map ? [c.map.title ?? "", ...c.map.places.map((p) => p.name)].filter(Boolean) : [])],
      caption: video.captions.find((x) => x.from <= at * FPS && at * FPS < x.to)?.text ?? "",
    })));
    frames.forEach((f, i) => {
      f.file = join(dir, `frame-${String(i + 1).padStart(3, "0")}.jpg`);
      f.sheet = join(dir, `sheet-${String(Math.floor(i / PER_SHEET) + 1).padStart(2, "0")}.jpg`);
      execFileSync(ffmpeg(), ["-v", "error", "-y", "-ss", f.at.toFixed(3), "-i", file, "-frames:v", "1", "-q:v", "3", f.file]);
    });
    const sheets = [...new Set(frames.map((f) => f.sheet))];
    sheets.forEach((sheet, i) => {
      const count = Math.min(PER_SHEET, frames.length - i * PER_SHEET);
      const across = tall ? 3 : 2;
      execFileSync(ffmpeg(), ["-v", "error", "-y", "-start_number", String(i * PER_SHEET + 1), "-i", join(dir, "frame-%03d.jpg"), "-frames:v", "1", "-vf", `trim=end_frame=${count},scale=${tall ? 500 : 800}:-2,tile=${across}x${Math.ceil(count / across)}:padding=8`, "-q:v", "3", sheet]);
    });
    const spoken = timings.videos[video.name]?.lines.map((l) => l.text).join(" ") ?? "";
    return {
      name: video.name, file, seconds: video.frames / FPS, draft: video.draft, sheets, frames,
      problems: [...stale, ...checkVideo(file, video, spoken), ...unlabeled(video), ...captionProblems(video.captions, video.frames)],
      look: slowSpots(video),
    };
  });
}

export function report(list: readonly Watched[], guide: string): string {
  const items = (title: string, lines: readonly string[]) => (lines.length ? [`\n${title}`, ...lines.map((l) => `- ${l}`)] : []);
  const text = list.flatMap((w) => [
    `\n# ${w.name}: ${clock(w.seconds)}${w.draft ? ". Stand-in voice, so this is a draft" : ""}`, w.file,
    ...items("Measured problems:", w.problems), ...items("May drag or rush:", w.look),
    "\nSheets, each read left to right, then down:",
    ...w.sheets.flatMap((sheet) => [sheet, ...w.frames.filter((f) => f.sheet === sheet).map((f) => `  ${clock(f.at)} clip ${f.clip}, ${f.type}, ${f.section} | label: ${f.labels.join(" · ") || "none"}${f.text.length ? ` | words: ${f.text.join(" / ")}` : ""}${f.caption ? ` | caption: ${f.caption}` : ""}\n    ${f.file}`)]),
  ]).join("\n").trim() + "\n";
  writeFileSync(guide, text);
  return text;
}
