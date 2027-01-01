import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { findConcept } from "../../skills/concept-collector/scripts/concept.ts";
import { html } from "../../skills/concept-collector/scripts/html.ts";
import type { Playlist } from "../../skills/concept-collector/scripts/schema.ts";
import { readJson, today } from "../../skills/concept-collector/scripts/store.ts";
import { openStudio } from "../../render/src/draw.ts";
import type { Studio } from "../../render/src/draw.ts";
import { GEO_FILES } from "../../render/src/geo.ts";
import { FPS } from "../../render/src/types.ts";
import type { Cut } from "../../render/src/types.ts";
import { CACHE } from "../intake/review.ts";
import { defineAgent } from "../shared/agent.ts";
import { episodeDir } from "../shared/episode.ts";
import { ffmpeg } from "../shared/ffmpeg.ts";
import { page } from "../shared/page.ts";
import { hashFile, put, putJson, readProduction, sha256, writeProduction } from "../shared/production.ts";
import { GEO_PATHS } from "../timeline/geo.ts";
import { storyboard } from "../timeline/storyboard.ts";
import { buildTimeline, layAudio, lookFor, readTimings, slowSpots, srt } from "../timeline/timeline.ts";
import type { Look, Media, VideoTimeline } from "../timeline/timeline.ts";
import { checkVideo, probe } from "./check.ts";
import { mixSound, musicNotes, readSound } from "./sound.ts";

export const KIT = join(homedir(), "Desktop/Yesterdays Everything/Branding/yesterdays-everything-brand-kit");
const KIT_FOLDERS: Record<Look, string> = { navy: "Navy-and-coral", torn: "Torn-posters", press: "Letterpress" };
const WIDEST = 3840;
const SAMPLE_SECONDS = 60;

export interface Rendered { files: string[]; problems: string[]; notes: string[]; draft: boolean; look: Look; made: number; reused: number; seconds: number; speed: number }
export interface RenderOptions {
  look?: Look; data?: string; cache?: string; kit?: string; music?: string;
  /** "stills" draws one frame of each shot, "rough" plays those with the sound, "sample" is the first minute, "full" everything. */
  mode?: "stills" | "rough" | "sample" | "full";
  studio?: (publicDir: string, work: string) => Promise<Studio>;
  log?: (text: string) => void;
}

const run = (...args: string[]) => execFileSync(ffmpeg(), ["-v", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
/** Writes to a side file first, so a stopped run never leaves half a file behind. */
function once(out: string, make: (part: string) => void): string {
  if (!existsSync(out)) {
    const part = out.replace(/(\.\w+)$/, ".part$1");
    make(part);
    renameSync(part, out);
  }
  return out;
}

/** Copies what the video shows into one folder. Originals and the brand kit are only read. */
function gather(here: string, kit: string, look: Look, files: string) {
  const assets = join(kit, "assets", KIT_FOLDERS[look]);
  mkdirSync(join(files, "geo"), { recursive: true });
  for (const key of Object.keys(GEO_FILES) as (keyof typeof GEO_FILES)[]) copyFileSync(GEO_PATHS[key], join(files, "geo", GEO_FILES[key]));
  cpSync(join(kit, "fonts"), join(files, "fonts"), { recursive: true });
  copyFileSync(join(assets, `${look}-opening.mp4`), join(files, "opening.mp4"));
  copyFileSync(join(assets, `${look}-endscreen.jpg`), join(files, "end.jpg"));
  const used = new Set(["geo", "fonts", "opening.mp4", "end.jpg"]);
  const sources = new Map<string, string>();
  const keep = (name: string) => { used.add(name); return name; };
  const media = (asset: string): Media => {
    const from = join(here, asset);
    const kind = extname(asset).toLowerCase();
    if ([".mp4", ".mov", ".webm", ".m4v", ".ogv", ".mpg", ".mpeg"].includes(kind)) {
      const { width, height, seconds } = probe(from);
      sources.set(asset, from);
      return { file: asset, width, height, seconds };
    }
    const clear = [".png", ".svg", ".webp", ".gif"].includes(kind);
    const name = `${sha256(readFileSync(from)).slice(0, 20)}.${clear || kind === ".pdf" ? "png" : "jpg"}`;
    once(join(files, name), (part) => {
      if (kind === ".pdf" || kind === ".svg") execFileSync("sips", ["-s", "format", "png", "-Z", "3000", from, "--out", part], { stdio: "ignore" });
      else run("-i", from, "-vf", `scale='min(${WIDEST},iw)':'min(${WIDEST},ih)':force_original_aspect_ratio=decrease:flags=lanczos`, "-frames:v", "1", "-update", "1", ...(clear ? [] : ["-q:v", "2"]), part);
    });
    const { width, height } = probe(join(files, name));
    return { file: keep(name), width, height };
  };
  /** Cuts out just the piece of a film the shot uses. */
  const excerpt = (clip: Cut["clips"][number]): Cut["clips"][number] => {
    const from = clip.film && sources.get(clip.film);
    if (!from) return clip;
    const seconds = clip.frames / FPS + 0.5;
    const name = `${sha256(`${sha256(readFileSync(from))} ${clip.start} ${seconds}`).slice(0, 20)}.mp4`;
    once(join(files, name), (part) => run("-ss", String(clip.start), "-i", from, "-t", String(seconds), "-an", "-vf", `fps=${FPS},scale='min(1920,iw)':-2:flags=lanczos,tpad=stop_mode=clone:stop_duration=1,format=yuv420p`, "-c:v", "libx264", "-crf", "16", "-preset", "fast", part));
    return { ...clip, film: keep(name), start: 0 };
  };
  const tidy = () => { for (const f of readdirSync(files)) if (!used.has(f)) rmSync(join(files, f), { recursive: true }); };
  // The kit's own style sheet, pointing at the copied fonts.
  const css = readFileSync(join(kit, "tokens.css"), "utf8").replaceAll('url("fonts/', 'url("/public/fonts/');
  return { media, excerpt, tidy, css, opening: probe(join(files, "opening.mp4")).seconds };
}

const cutOf = ({ look, draft, width, height, frames, clips, captions }: VideoTimeline, css: string): Cut => ({ look, draft, width, height, frames, clips, captions, css });

/** One stretch of a video as its own small one, starting from zero. */
export function slice(cut: Cut, from: number, to: number): Cut {
  return {
    ...cut, frames: to - from,
    clips: cut.clips.filter((c) => c.from < to && c.from + c.frames > from).map((c) => ({ ...c, from: c.from - from, frames: Math.min(c.frames, to - c.from) })),
    captions: cut.captions.filter((c) => c.from < to && c.to > from).map((c) => ({ ...c, from: Math.max(0, c.from - from), to: Math.min(to, c.to) - from })),
  };
}

/** Where each part of the script starts and ends, in frames. */
export const parts = (cut: Cut): [number, number][] => {
  const starts = cut.clips.filter((c, i) => c.section !== cut.clips[i - 1]?.section).map((c) => c.from);
  return starts.map((from, i) => [from, starts[i + 1] ?? cut.frames]);
};

/** A change to any of the drawing code means drawing again. */
const codeHash = () => {
  const dir = join(import.meta.dirname, "../../render/src");
  return sha256(readdirSync(dir).filter((f) => f !== "draw.ts").sort().map((f) => readFileSync(join(dir, f), "utf8")).join("\n"));
};

/** Everything a video is built from, so a later change to the shots, voice or music is noticed. */
export const madeFrom = (here: string): string => sha256(["storyboard.json", "timings.json", "sound.json"].map((f) => (existsSync(join(here, f)) ? hashFile(join(here, f)) : "")).join());

/** One hash for the finished video and its Shorts, so an approval is for exactly these files. */
export const filesHash = (files: readonly string[]): string => sha256(files.map(hashFile).join());

export const fileName = (video: string) => (video === "Video" ? "" : `-${video.toLowerCase().replace(" ", "-")}`);

/** Builds the video and its Shorts from the approved storyboard and the narration, then checks them. */
export async function render(root: string, slug: string, { look: asked, data = join(root, "concept-data"), cache = CACHE, kit = KIT, music, mode = "full", studio: open = openStudio, log = () => {} }: RenderOptions = {}): Promise<Rendered> {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  const here = episodeDir(root, slug);
  const board = storyboard(root, slug, undefined, { data, cache });
  if (board.problems.length) throw new Error(`The storyboard doesn't pass its checks: ${board.problems.join("; ")}`);
  if (!production.approvals.storyboard || production.stages.storyboard?.inputs !== sha256(readFileSync(join(here, "storyboard.json")))) throw new Error("Robyn hasn't approved this storyboard yet");
  if (!existsSync(join(here, "timings.json"))) throw new Error("There's no narration yet. Run videos narrate first");
  const timings = readTimings(here);
  if (timings.script !== production.script.sha256) throw new Error("The script has changed since it was narrated. Run videos narrate again");
  const gone = Object.values(timings.videos).filter((v) => !existsSync(v.audio));
  if (gone.length) throw new Error("The narration's sound files are gone. Run videos narrate again");

  const { concept } = findConcept(data, production.concept);
  const playlist = readJson<Playlist[]>(data, "playlists.json").find((p) => p.id === concept.playlist)?.name ?? concept.playlist ?? "";
  const look = asked ?? production.look ?? lookFor(playlist);
  if (!look) throw new Error(`The brand kit has no look for ${playlist} yet. Ask Robyn to pick navy, torn or press, then add --look`);
  if (!Object.hasOwn(KIT_FOLDERS, look)) throw new Error("--look is navy, torn or press");
  if (!existsSync(join(kit, "tokens.css"))) throw new Error(`The brand kit isn't at ${kit}`);

  const work = join(cache, slug, "render");
  const files = join(work, "public");
  const done = join(work, "parts");
  for (const dir of [files, done]) mkdirSync(dir, { recursive: true });
  const { media, excerpt, tidy, css, opening } = gather(here, kit, look, files);
  const videos = buildTimeline(board, timings, look, media, opening).map((v) => ({ ...v, clips: v.clips.map(excerpt) }));
  tidy();

  const result: Rendered = { files: [], problems: [], notes: [], draft: timings.voice === "draft", look, made: 0, reused: 0, seconds: videos.reduce((n, v) => n + v.frames / FPS, 0), speed: 0 };
  const code = codeHash();
  let studio: Studio | undefined;
  const draw = async () => (studio ??= await open(files, work));
  let [drawn, took] = [0, 0];
  /** Draws a stretch, or uses the one from last time if nothing in it changed. */
  const film = async (cut: Cut, name: string): Promise<string> => {
    const out = join(done, `${sha256(code + JSON.stringify(cut)).slice(0, 24)}.mp4`);
    if (existsSync(out)) { result.reused++; return out; }
    const part = out.replace(/mp4$/, "part.mp4");
    const s = await draw();
    const began = Date.now();
    let told = 0;
    await s.film(cut, part, (p) => { if (p >= told + 0.25 && p < 1) { told = p; log(`${name}: ${Math.round(p * 100)}%`); } });
    renameSync(part, out);
    took += (Date.now() - began) / 1000;
    drawn += cut.frames / FPS;
    result.made++;
    log(`${name}: done`);
    return out;
  };
  const sound = readSound(here);
  if (mode !== "stills") result.notes.push(...videos.flatMap((v) => [...slowSpots(v), ...musicNotes(v, sound)]));
  const mix = (video: VideoTimeline, pictures: readonly string[], out: string, seconds = video.frames / FPS) => {
    const [list, wav, part] = [join(work, "list.txt"), join(work, "voice.wav"), out.replace(/mp4$/, "part.mp4")];
    writeFileSync(list, pictures.map((p) => `file '${p.replaceAll("'", "'\\''")}'`).join("\n"));
    layAudio(timings.videos[video.name]!.audio, video.pieces, wav);
    mixSound(video, wav, ["-f", "concat", "-safe", "0", "-i", list], part, seconds, { sound, work, ...(music && { folder: music }) });
    renameSync(part, out);
    rmSync(wav);
  };
  /** One frame from every clip, late enough that its words, pins and routes have all arrived. */
  const freeze = async (folder: string, captions: boolean) => {
    const dir = join(work, folder);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const jobs = videos.flatMap((v) => v.clips.map((c, i) => ({ v, c, file: join(dir, `${v.name.toLowerCase().replace(" ", "-")}-${String(i + 1).padStart(3, "0")}.jpg`) })));
    const s = await draw();
    for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(({ v, c, file }) => s.still({ ...slice(cutOf(v, css), c.from, c.from + c.frames), ...(!captions && { captions: [] }) }, Math.max(0, c.frames - 8), file)));
    return jobs;
  };

  try {
    if (mode === "stills") {
      const jobs = await freeze("stills", true);
      const sheet = join(work, "stills.html");
      writeFileSync(sheet, stillsPage(board.title, videos.map((v) => ({ name: v.name, shots: jobs.filter((j) => j.v === v).map(({ c, file }) => ({ file, type: c.type, at: c.from / FPS })) }))));
      result.files.push(sheet, ...jobs.map((j) => j.file));
      return result;
    }
    if (mode === "rough") {
      const jobs = await freeze("rough", false);
      for (const video of videos) {
        const mine = jobs.filter((j) => j.v === video);
        const [list, silent, out] = [join(work, "rough.txt"), join(work, "rough-silent.mp4"), join(work, `rough${fileName(video.name)}.mp4`)];
        // The last picture is listed twice because ffmpeg ignores the final length.
        writeFileSync(list, [...mine.map(({ c, file }) => `file '${file.replaceAll("'", "'\\''")}'\nduration ${(c.frames / FPS).toFixed(5)}`), `file '${mine.at(-1)!.file.replaceAll("'", "'\\''")}'`].join("\n"));
        run("-f", "concat", "-safe", "0", "-i", list, "-vf", `fps=${FPS},format=yuv420p`, "-frames:v", String(video.frames), "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", silent);
        mix(video, [silent], out);
        rmSync(silent);
        result.files.push(out);
      }
      return result;
    }
    if (mode === "sample") {
      const video = videos[0]!;
      const frames = Math.min(video.frames, SAMPLE_SECONDS * FPS);
      const out = join(work, "sample.mp4");
      mix(video, [await film(slice(cutOf(video, css), 0, frames), "Sample")], out, frames / FPS);
      result.files.push(out);
      return result;
    }
    // The video approval is for one exact file, so a new one clears it.
    for (const video of videos) {
      const whole = cutOf(video, css);
      const pictures: string[] = [];
      for (const [from, to] of parts(whole)) pictures.push(await film(slice(whole, from, to), `${video.name}, ${video.clips.find((c) => c.from === from)!.section}`));
      const out = join(here, `render${fileName(video.name)}.mp4`);
      mix(video, pictures, out);
      put(join(here, `captions${fileName(video.name)}.srt`), srt(video.captions));
      result.problems.push(...checkVideo(out, video, timings.videos[video.name]!.lines.map((l) => l.text).join(" ")).map((p) => `${video.name}: ${p}`));
      result.files.push(out);
    }
    putJson(join(here, "timeline.json"), videos);
    const inputs = filesHash(result.files);
    const { render: before, madeFrom: _, ...stages } = production.stages;
    writeProduction(root, slug, {
      ...production, look,
      stages: result.problems.length ? stages : { ...stages, render: before?.inputs === inputs ? before : { inputs, at: today() }, madeFrom: { inputs: madeFrom(here), at: today() } },
      approvals: { ...production.approvals, video: !result.problems.length && before?.inputs === inputs ? production.approvals.video : null },
    });
    return result;
  } finally {
    result.speed = drawn ? took / drawn : 0;
    await studio?.close();
  }
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const stillsPage = (title: string, videos: { name: string; shots: { file: string; type: string; at: number }[] }[]) => page(`Every shot: ${title}`, html`${videos.map((v) => html`<h2>${v.name}</h2><ol class="grid">${v.shots.map((s, i) => html`<li><img src="${pathToFileURL(s.file).href}" alt="Clip ${i + 1} of ${v.name}, ${s.type}" loading="lazy"><h3>Clip ${i + 1}: ${s.type}, ${clock(s.at)}</h3></li>`)}</ol>`)}`);

export default defineAgent({ name: "render", needs: "script_approved", run: async ({ root, episode }) => {
  const { problems } = await render(root, episode!.slug, { log: console.log });
  if (problems.length) throw new Error(problems.join("\n"));
} });
