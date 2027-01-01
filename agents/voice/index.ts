import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { CACHE } from "../intake/review.ts";
import { defineAgent } from "../shared/agent.ts";
import { episodeDir } from "../shared/episode.ts";
import { ffmpeg } from "../shared/ffmpeg.ts";
import { putJson, readProduction, sha256, writeProduction } from "../shared/production.ts";
import { numberLines } from "../timeline/storyboard.ts";
import { say } from "./say.ts";
import { readWav, trim, writeWav } from "./wav.ts";

const SETTINGS = { exaggeration: 0.5, cfg_weight: 0.5, temperature: 0.8 };
const TRIES = 3;
const PAUSE = { line: 0.35, section: 1.1 };
/** Words a second. A take outside this has almost certainly skipped, repeated or stretched something. */
const PACE = { slow: 1.1, fast: 5 };

export interface Job { voice: string | null; settings: typeof SETTINGS; lines: { text: string; seed: number; out: string }[] }
export interface Word { text: string; start: number; end: number }
export interface Aligned { words: Word[]; wrong: string | null }
export interface AlignJob { wav: string; text: string; out: string }
/** `words` are the script's own words, for captions, timed from when the voice says them. */
export interface TimedLine { n: number; section: string; start: number; end: number; text: string; words: Word[] }
export interface Timings { voice: string; script: string; videos: Record<string, { audio: string; seconds: number; lines: TimedLine[] }> }
export interface Narrated { made: number; reused: number; draft: boolean; suspect: { n: number; text: string; why: string }[]; timings: Timings; listen: string[] }
export interface NarrateOptions { draft?: boolean; lines?: [number, number]; cache?: string; voice?: string; speak?: (job: Job) => void; align?: (jobs: AlignJob[]) => void }

/** Runs one of the voice scripts in Chatterbox's own Python, away from the repo. */
function python(script: string, folder: string, job: unknown): void {
  const home = process.env.CHATTERBOX_HOME ?? join(homedir(), "ChatterboxTTS");
  const program = join(home, "venv/bin/python");
  if (!existsSync(program)) throw new Error(`Chatterbox isn't at ${home}. Set CHATTERBOX_HOME`);
  const file = join(folder, `${script}.json`);
  writeFileSync(file, JSON.stringify(job));
  const { status, stderr } = spawnSync(program, ["-I", join(import.meta.dirname, `${script}.py`), file], {
    stdio: ["ignore", "inherit", "pipe"], encoding: "utf8", maxBuffer: 1e9, env: { ...process.env, HF_HOME: join(home, "models"), PYTORCH_ENABLE_MPS_FALLBACK: "1" },
  });
  if (status !== 0) throw new Error(`${script}.py stopped: ${stderr.trim().split("\n").at(-1)}`);
}

const chatterbox = (job: Job) => python("speak", dirname(job.lines[0]!.out), job);
const aligner = (jobs: AlignJob[]) => python("align", dirname(jobs[0]!.out), jobs);
const timesOf = (take: string) => take.replace(/wav$/, "json");
const readTimes = (take: string) => JSON.parse(readFileSync(timesOf(take), "utf8")) as Aligned;

const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Gives the script's words the times of the spoken ones. "1920" gets the whole of "nineteen twenty". */
export function scriptWords(text: string, spoken: readonly Word[]): Word[] {
  const written = text.split(/\s+/).filter(plain);
  const out: Word[] = [];
  let [i, j] = [0, 0];
  while (i < written.length && spoken.length) {
    // Skip ahead to the next word that's the same in both, and share the time between out among the rest.
    let [a, b] = [written.length, spoken.length];
    for (let k = i; k < written.length; k++) {
      const same = spoken.findIndex((s, at) => at >= j + (k - i) && plain(s.text) === plain(written[k]!));
      if (same >= 0) { [a, b] = [k, same]; break; }
    }
    if (a > i) {
      const from = spoken[Math.min(j, spoken.length - 1)]!.start;
      const to = spoken[Math.max(j, b - 1)]?.end ?? spoken.at(-1)!.end;
      const each = Math.max(0, to - from) / (a - i);
      for (let k = i; k < a; k++) out.push({ text: written[k]!, start: from + each * (k - i), end: from + each * (k - i + 1) });
    }
    if (a < written.length) out.push({ ...spoken[b]!, text: written[a]! });
    [i, j] = [a + 1, b + 1];
  }
  return out;
}

const problem = (file: string, text: string): string | null => {
  const { rate, samples } = trim(readWav(file));
  const pace = text.split(/[\s-]+/).length / (samples.length / rate);
  // One or two words can fairly be slow, so only longer lines are held to the slow limit.
  return !samples.length ? "silent" : pace > PACE.fast ? "too fast, so words may be missing" : pace < PACE.slow && text.split(/\s+/).length > 2 ? "too slow, so something may be repeated" : readTimes(file).wrong;
};

/** Levels the voice to -16 LUFS, measuring first so its natural ups and downs stay. */
function level(from: string, wav: string, mp3: string): void {
  const target = "loudnorm=I=-16:TP=-1.5:LRA=11";
  const { stderr } = spawnSync(ffmpeg(), ["-hide_banner", "-i", from, "-af", `${target}:print_format=json`, "-f", "null", "-"], { encoding: "utf8" });
  const found = /\{[^{}]*"input_i"[^{}]*\}/.exec(stderr)?.[0];
  if (!found) throw new Error(`Couldn't measure how loud ${from} is`);
  const m = JSON.parse(found) as Record<string, string>;
  const measured = `measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  execFileSync(ffmpeg(), ["-v", "error", "-y", "-i", from, "-af", `${target}:${measured}`, "-ar", "48000", wav]);
  execFileSync(ffmpeg(), ["-v", "error", "-y", "-i", wav, "-b:a", "192k", mp3]);
}

/** Speaks the approved script, one take per line, and works out when every line starts and ends. */
export function narrate(root: string, slug: string, { draft = false, lines: only, cache = CACHE, voice = process.env.VOICE_SAMPLE_PATH, speak = chatterbox, align = aligner }: NarrateOptions = {}): Narrated {
  const production = readProduction(root, slug);
  if (!production) throw new Error(`${slug} hasn't been started. Run videos start first`);
  if (!only && !production.approvals.storyboard) throw new Error("Robyn hasn't approved the storyboard yet. Use --lines to try the voice on a few lines");
  if (!draft && !voice) throw new Error("There's no recording of Robyn's voice yet. Set VOICE_SAMPLE_PATH, or add --draft for the stand-in voice");
  if (!draft && !existsSync(voice!)) throw new Error("VOICE_SAMPLE_PATH points to a file that isn't there");
  const here = episodeDir(root, slug);
  const script = readFileSync(join(here, "script.md"), "utf8");
  if (sha256(script) !== production.script.sha256) throw new Error("The script has changed since it was approved. Run videos start again");

  const names = JSON.parse(readFileSync(join(import.meta.dirname, "pronunciations.json"), "utf8")) as Record<string, string>;
  const who = draft ? "draft" : sha256(readFileSync(voice!));
  const all = numberLines(script).filter((l) => !only || (l.n >= only[0] && l.n <= only[1]));
  if (!all.length) throw new Error("There are no lines with those numbers");
  const work = join(cache, slug, "voice");
  const takes = join(work, "takes");
  mkdirSync(takes, { recursive: true });
  const spoken = all.map((l) => {
    const text = say(l.text, names);
    const key = sha256(JSON.stringify([text, who, SETTINGS])).slice(0, 24);
    return { ...l, say: text, file: (seed: number) => join(takes, `${key}-${seed}.wav`) };
  });

  const good = new Map<number, string>();
  let made = 0;
  for (let seed = 1; seed <= TRIES; seed++) {
    const left = spoken.filter((l) => !good.has(l.n));
    const need = [...new Map(left.filter((l) => !existsSync(l.file(seed))).map((l) => [l.file(seed), { text: l.say, seed, out: l.file(seed) }])).values()];
    if (need.length) speak({ voice: draft ? null : voice!, settings: SETTINGS, lines: need });
    made += need.length;
    const untimed = [...new Map(left.filter((l) => !existsSync(timesOf(l.file(seed)))).map((l) => [l.file(seed), { wav: l.file(seed), text: l.say, out: timesOf(l.file(seed)) }])).values()];
    if (untimed.length) align(untimed);
    for (const l of left) if (!problem(l.file(seed), l.say)) good.set(l.n, l.file(seed));
  }
  const suspect = spoken.filter((l) => !good.has(l.n)).map((l) => ({ n: l.n, text: l.text, why: problem(l.file(1), l.say)! }));

  const timings: Timings = { voice: who, script: production.script.sha256, videos: {} };
  const listen: string[] = [];
  for (const video of new Set(spoken.map((l) => l.video))) {
    const parts: Int16Array[] = [];
    const timed: TimedLine[] = [];
    let [at, rate, section] = [0, 0, ""];
    for (const l of spoken.filter((x) => x.video === video)) {
      const take = good.get(l.n) ?? l.file(1);
      const sound = trim(readWav(take));
      rate ||= sound.rate;
      if (sound.rate !== rate) throw new Error("The takes have different sample rates");
      if (timed.length) {
        const gap = new Int16Array(Math.round((l.section === section ? PAUSE.line : PAUSE.section) * rate));
        parts.push(gap);
        at += gap.length;
      }
      section = l.section;
      timed.push({ n: l.n, section, start: at / rate, end: (at + sound.samples.length) / rate, text: l.text,
        words: scriptWords(l.text, readTimes(take).words).map((w) => ({ text: w.text, start: at / rate + w.start - sound.cut, end: at / rate + w.end - sound.cut })) });
      parts.push(sound.samples);
      at += sound.samples.length;
    }
    const joined = new Int16Array(at);
    parts.reduce((to, part) => { joined.set(part, to); return to + part.length; }, 0);
    const name = `${only ? "sample" : "narration"}${video === "Video" ? "" : `-${video.toLowerCase().replace(" ", "-")}`}`;
    const [raw, wav, mp3] = [join(work, `${name}-raw.wav`), join(work, `${name}.wav`), join(only ? work : here, `${name}.mp3`)];
    writeWav(raw, { rate, samples: joined });
    level(raw, wav, mp3);
    rmSync(raw);
    timings.videos[video] = { audio: wav, seconds: at / rate, lines: timed };
    listen.push(mp3);
  }
  if (!only) {
    putJson(join(here, "timings.json"), timings);
    const inputs = sha256(JSON.stringify(spoken.map((l) => good.get(l.n) ?? l.file(1))));
    if (production.stages.narrate?.inputs !== inputs) writeProduction(root, slug, { ...production, stages: { ...production.stages, narrate: { inputs, at: new Date().toISOString().slice(0, 10) } } });
  }
  return { made, reused: new Set(spoken.map((l) => l.file(1))).size - Math.min(made, spoken.length), draft, suspect, timings, listen };
}

export default defineAgent({ name: "voice", needs: "script_approved", run: async ({ root, episode }) => void narrate(root, episode!.slug) });
