import { execFileSync, spawnSync } from "node:child_process";
import { FPS } from "../../render/src/types.ts";
import { ffmpeg, ffprobe } from "../shared/ffmpeg.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";
import { MIX } from "./sound.ts";

/** How close the finished mix has to be to its target. */
const LOUD = { target: MIX.loudness, within: 1.5, peak: -1.5 };
/** The longest quiet that isn't planned. Pauses between parts of the script are 1.1 seconds. */
const LONGEST_QUIET = 2;

export const probe = (file: string) => {
  const found = JSON.parse(execFileSync(ffprobe(), ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" })) as { streams: Record<string, string>[]; format: Record<string, string> };
  const video = found.streams.find((s) => s.codec_type === "video");
  const audio = found.streams.find((s) => s.codec_type === "audio");
  const [a = 0, b = 1] = (video?.r_frame_rate ?? "0/1").split("/").map(Number);
  return { width: Number(video?.width ?? 0), height: Number(video?.height ?? 0), fps: a / b, clear: /a|pal8/.test((video?.pix_fmt ?? "").replace(/^gray.*/, "")), seconds: Number(found.format.duration ?? 0), sound: audio ? Number(audio.duration ?? found.format.duration) : 0 };
};

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const spans = (log: string, pattern: RegExp) => [...log.matchAll(pattern)].map((m) => [Number(m[1]), Number(m[2])] as const);

/** Everything wrong with a finished video. `spoken` is the script it should say. */
export function checkVideo(file: string, want: VideoTimeline, spoken: string): string[] {
  const problems: string[] = [];
  const is = probe(file);
  const length = want.frames / FPS;
  if (is.width !== want.width || is.height !== want.height) problems.push(`It's ${is.width}x${is.height}, not ${want.width}x${want.height}`);
  if (Math.abs(is.fps - FPS) > 0.01) problems.push(`It's ${is.fps.toFixed(2)} frames a second, not ${FPS}`);
  if (Math.abs(is.seconds - length) > 0.2) problems.push(`It's ${clock(is.seconds)} long, not ${clock(length)}`);
  if (!is.sound) return [...problems, "It has no sound"];
  if (Math.abs(is.sound - length) > 0.2) problems.push(`The sound is ${clock(is.sound)} long, not ${clock(length)}`);

  const { stderr } = spawnSync(ffmpeg(), ["-hide_banner", "-nostats", "-i", file, "-vf", "scale=320:-2,blackdetect=d=0.1:pix_th=0.06:pic_th=0.995", "-af", `silencedetect=n=-45dB:d=${LONGEST_QUIET},ebur128=peak=true:framelog=quiet`, "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1e9 });
  const shotAt = (s: number) => want.clips.findIndex((c) => s * FPS < c.from + c.frames) + 1;
  for (const [from, to] of spans(stderr, /black_start:([\d.]+) black_end:([\d.]+)/g)) problems.push(`Black from ${clock(from)} to ${clock(to)}, in clip ${shotAt(from)}`);
  for (const [end, quiet] of spans(stderr, /silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)) {
    const from = end - quiet;
    const planned = want.quiet.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(end, b) - Math.max(from, a)), 0);
    if (quiet - planned > LONGEST_QUIET) problems.push(`No sound from ${clock(from)} to ${clock(end)}. B-roll with no narration needs music`);
  }
  const report = stderr.slice(stderr.lastIndexOf("Summary:"));
  const [loud, peak] = [/I:\s+(-?[\d.]+|-inf) LUFS/, /Peak:\s+(-?[\d.]+|-inf) dBFS/].map((p) => Number(p.exec(report)?.[1] ?? NaN));
  if (!(Math.abs(loud! - LOUD.target) <= LOUD.within)) problems.push(`The sound is ${loud} LUFS, not about ${LOUD.target}`);
  if (!(peak! <= LOUD.peak)) problems.push(`The loudest moment is ${peak} dB. The most is ${LOUD.peak}`);

  const plain = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).join(" ");
  if (plain(want.captions.map((c) => c.text).join(" ")) !== plain(spoken)) problems.push("The captions don't match the script");
  return problems;
}
