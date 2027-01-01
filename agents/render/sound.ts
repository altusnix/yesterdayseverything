import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, readdirSync, rmSync, writeSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { episodeDir } from "../shared/episode.ts";
import { ffmpeg } from "../shared/ffmpeg.ts";
import { putJson } from "../shared/production.ts";
import { numberLines } from "../timeline/storyboard.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";
import { refusal } from "../intake/assets.ts";
import type { Credited } from "../metadata/credits.ts";

/** Where Robyn saves downloaded music. Each track needs an entry in the rights.json beside it. */
export const MUSIC = join(homedir(), "Desktop/Yesterdays Everything/Music");
/** What the finished mix is leveled to, and the limiter that keeps small peaks in check. */
export const MIX = { loudness: -14, ceiling: 0.76 };
/** Cleans up low rumble and evens out the voice a little. */
const VOICE = "highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=10:release=200";
/** How far music sits under the voice, in dB: while someone speaks, and while nobody does. */
export const UNDER = { speech: 20, rest: 8 };
const VOICE_LEVEL = -16;
const RATE = 48000;
/** Each gain step is a hundredth of a second, and changes are spread over half a second. */
const STEP = RATE / 100;
const SMOOTH = 25;
const SAME_TRACK_MINUTES = 4;

/** One change of music. No track means it stops. */
export interface Cue { line: number; track: string | null; why: string }
export type Track = Credited & { seconds?: number };
export interface Sound { cues: (Cue & { entry?: Track })[] }

/** The loudness of a sound file in LUFS, after any filters. */
export function loudness(input: readonly string[], filters = "anull"): number {
  const { stderr } = spawnSync(ffmpeg(), ["-hide_banner", "-nostats", ...input, "-vn", "-af", `${filters},ebur128=framelog=quiet`, "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1e9 });
  const found = Number(/I:\s+(-?[\d.]+) LUFS/.exec(stderr.slice(stderr.lastIndexOf("Summary:")))?.[1] ?? NaN);
  if (!Number.isFinite(found) || found <= -70) throw new Error(`Couldn't measure how loud ${input.at(-1)} is. It may be silent`);
  return found;
}

/** The tracks in the Music folder: the ones that can be used, and what's wrong with the rest. */
export function tracks(folder = MUSIC): { use: Track[]; problems: string[] } {
  if (!existsSync(folder)) return { use: [], problems: [] };
  const log = existsSync(join(folder, "rights.json")) ? JSON.parse(readFileSync(join(folder, "rights.json"), "utf8")) as Track[] : [];
  const use: Track[] = [];
  const problems: string[] = [];
  for (const file of readdirSync(folder).filter((f) => [".mp3", ".wav", ".m4a", ".flac", ".aac"].includes(extname(f).toLowerCase())).sort()) {
    const entry = log.find((e) => e.file === file);
    const license = entry?.rights_statement ?? "";
    // YouTube's own library and bought licenses aren't public domain, so their exact license name counts as cleared.
    const why = !entry ? "isn't in rights.json" : !entry.title || !entry.source_url || !license ? "needs its title, source_url and rights_statement in rights.json"
      : /youtube audio library license|^licensed\b/i.test(license) ? null : refusal(entry);
    if (why) problems.push(`${file}: ${why}`); else use.push(entry!);
  }
  return { use, problems };
}

export const readSound = (here: string): Sound => (existsSync(join(here, "sound.json")) ? JSON.parse(readFileSync(join(here, "sound.json"), "utf8")) as Sound : { cues: [] });

/** Checks where music starts and stops, and saves it with each track's rights. */
export function planMusic(root: string, slug: string, cues: readonly Cue[], folder = MUSIC): Sound {
  const here = episodeDir(root, slug);
  const lines = numberLines(readFileSync(join(here, "script.md"), "utf8"));
  const { use } = tracks(folder);
  const problems: string[] = [];
  const sound: Sound = { cues: cues.map((cue, i) => {
    const entry = use.find((t) => t.file === cue.track);
    if (!lines.some((l) => l.n === cue.line)) problems.push(`Cue ${i + 1}: there's no line ${cue.line}`);
    if (i && cue.line <= cues[i - 1]!.line) problems.push(`Cue ${i + 1}: cues go in the order of the script`);
    if (cue.track !== null && !entry) problems.push(`Cue ${i + 1}: ${cue.track} isn't in the Music folder with its rights logged`);
    if (!cue.why?.trim()) problems.push(`Cue ${i + 1}: needs a why`);
    return { line: cue.line, track: cue.track, why: cue.why, ...(entry && { entry }) };
  }) };
  if (problems.length) throw new Error(problems.join("\n"));
  putJson(join(here, "sound.json"), sound);
  return sound;
}

interface Stretch { track: string; from: number; to: number }
/** Where each track plays in one video, in seconds. */
export function stretches(video: VideoTimeline, { cues }: Sound): Stretch[] {
  const end = video.frames / 30;
  const mine = cues.filter((c) => video.starts[c.line] !== undefined).map((c) => ({ track: c.track, from: (c.track ? video.starts : video.stops)[c.line]! }));
  return mine.flatMap(({ track, from }, i) => (track ? [{ track, from, to: mine[i + 1]?.from ?? end }] : []));
}

/** Music that runs too long without changing. */
export const musicNotes = (video: VideoTimeline, sound: Sound): string[] => stretches(video, sound).filter((s) => s.to - s.from > SAME_TRACK_MINUTES * 60)
  .map((s) => `${video.name}: ${s.track} plays for ${Math.round((s.to - s.from) / 60)} minutes. Change it where the story turns`);

/** How loud the music is at each step, from 0 to 1, before the track's own level. */
export function envelope(video: VideoTimeline, { from, to }: Stretch): Float32Array {
  const steps = Math.round((to - from) * 100);
  const level = new Float32Array(steps).fill(10 ** (-UNDER.speech / 20));
  const set = (spans: readonly (readonly [number, number])[], value: number) => {
    for (const [a, b] of spans) level.fill(value, Math.max(0, Math.round((a - from) * 100)), Math.max(0, Math.round((b - from) * 100)));
  };
  set(video.rests, 10 ** (-UNDER.rest / 20));
  set(video.drops, 0);
  // Start and stop from silence, and turn every jump into a half-second slope.
  const out = new Float32Array(steps);
  let sum = 0;
  for (let i = -SMOOTH; i < steps + SMOOTH; i++) {
    sum += (level[i + SMOOTH] ?? 0) - (level[i - SMOOTH - 1] ?? 0);
    if (i >= 0 && i < steps) out[i] = Math.max(0, sum / (2 * SMOOTH + 1));
  }
  return out;
}

/** Writes all of a video's music as raw stereo sound, one second at a time so long videos stay light. Returns null when there's none. */
function playMusic(video: VideoTimeline, sound: Sound, folder: string, work: string): string | null {
  const plan = stretches(video, sound);
  if (!plan.length) return null;
  const out = join(work, "music.raw");
  const file = openSync(out, "w");
  try {
    const total = Math.round((video.frames / 30) * RATE);
    let at = 0;
    const quiet = (until: number) => { while (at < until) { const n = Math.min(RATE, until - at); writeSync(file, Buffer.alloc(n * 4)); at += n; } };
    for (const s of plan) {
      const source = join(folder, s.track);
      if (!existsSync(source)) throw new Error(`${s.track} is gone from the Music folder`);
      const gain = 10 ** ((VOICE_LEVEL - loudness(["-i", source])) / 20);
      const raw = execFileSync(ffmpeg(), ["-v", "error", "-i", source, "-vn", "-f", "s16le", "-ac", "2", "-ar", String(RATE), "-"], { maxBuffer: 2 ** 31 - 1 });
      const samples = new Int16Array(Uint8Array.from(raw).buffer);
      const levels = envelope(video, s);
      quiet(Math.min(total, Math.round(s.from * RATE)));
      const begin = at;
      const end = Math.min(total, Math.round(s.to * RATE));
      while (at < end) {
        const n = Math.min(RATE, end - at);
        const part = new Int16Array(n * 2);
        for (let i = 0; i < n; i++) {
          const t = at - begin + i;
          const g = gain * (levels[Math.min(levels.length - 1, Math.floor(t / STEP))] ?? 0);
          for (const c of [0, 1]) part[i * 2 + c] = Math.max(-32768, Math.min(32767, samples[(t * 2 + c) % samples.length]! * g));
        }
        writeSync(file, Buffer.from(part.buffer));
        at += n;
      }
    }
    quiet(total);
  } finally { closeSync(file); }
  return out;
}

/** Mixes the voice and music, levels the result, and joins it to the picture. `picture` is ffmpeg's input for it. */
export function mixSound(video: VideoTimeline, voice: string, picture: readonly string[], out: string, seconds: number, { sound, folder = MUSIC, work }: { sound: Sound; folder?: string; work: string }): void {
  const music = playMusic(video, sound, folder, work);
  const mixed = join(work, "mix.wav");
  const run = (...args: string[]) => execFileSync(ffmpeg(), ["-v", "error", "-y", ...args], { stdio: ["ignore", "ignore", "pipe"] });
  try {
    const clean = `aresample=${RATE},${VOICE},aformat=channel_layouts=stereo`;
    // The compressor changes the voice's level, so bring it back to where the music expects it.
    const fix = (VOICE_LEVEL - loudness(["-i", voice], clean)).toFixed(2);
    run("-i", voice, ...(music ? ["-f", "s16le", "-ar", String(RATE), "-ac", "2", "-i", music] : []), "-filter_complex",
      `[0:a]${clean},volume=${fix}dB,apad[v]${music ? ";[v][1:a]amix=inputs=2:duration=longest:normalize=0[o]" : ";[v]anull[o]"}`, "-map", "[o]", "-t", seconds.toFixed(3), "-c:a", "pcm_f32le", mixed);
    const gain = (MIX.loudness - loudness(["-i", mixed])).toFixed(2);
    run(...picture, "-i", mixed, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", `volume=${gain}dB,alimiter=limit=${MIX.ceiling}:level=false,apad`, "-ar", String(RATE), "-ac", "2", "-c:a", "aac", "-b:a", "384k", "-t", seconds.toFixed(3), "-movflags", "+faststart", out);
  } finally { for (const f of [music, mixed]) if (f) rmSync(f, { force: true }); }
}
