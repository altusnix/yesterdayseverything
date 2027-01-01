import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { dataFolder, finishedConcept, writeConcept } from "../../skills/concept-collector/scripts/fixtures.ts";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import type { Studio } from "../../render/src/draw.ts";
import type { Cut } from "../../render/src/types.ts";
import { ffmpeg } from "../shared/ffmpeg.ts";
import { readProduction, sha256, writeProduction } from "../shared/production.ts";
import { approveStoryboard, storyboard } from "../timeline/storyboard.ts";
import type { Shot } from "../timeline/storyboard.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";
import { narrate } from "../voice/index.ts";
import { writeWav } from "../voice/wav.ts";
import { checkVideo } from "./check.ts";
import { parts, render, slice } from "./index.ts";
import type { RenderOptions } from "./index.ts";

// A made-up episode, a made-up brand kit and a stand-in for the browser, all in a temporary folder.
const SLUG = "a-made-up-house";
const SCRIPT = "## Cold open\n\nThe house came by train [S1]. It was built in 1920 [S1].\n\n## Chapter 1: The plan\n\nTwo people drew it [S2] [S3].\n\n## Short 1\n\nIt came by train [S1].\n";
const SHOTS: Shot[] = [
  { type: "photo", lines: [1, 1], asset: 1, why: "The house" },
  { type: "timeline", lines: [2, 2], text: ["Built in 1920"], source: "S1", why: "The year" },
  { type: "opening", why: "After the cold open" },
  { type: "chapter", text: ["The plan"], why: "New part" },
  { type: "film", lines: [3, 3], asset: 2, start: 1, why: "The plan" },
  { type: "photo", lines: [4, 4], asset: 1, why: "The house" },
];
const ff = (...args: string[]) => execFileSync(ffmpeg(), ["-v", "error", "-y", ...args]);
const color = (out: string, size: string, seconds: number, c = "0x1e2a72") => ff("-f", "lavfi", "-i", `color=${c}:s=${size}:r=30:d=${seconds}`, "-pix_fmt", "yuv420p", "-preset", "ultrafast", out);
let root = "", data = "", here = "", drawn: Cut[] = [];
const studio = async (): Promise<Studio> => ({
  film: async (cut, out) => { drawn.push(cut); color(out, `${cut.width}x${cut.height}`, cut.frames / 30); },
  still: async (_, __, out) => writeFileSync(out, "x"),
  close: async () => {},
});
const go = (more: RenderOptions = {}) => { drawn = []; return render(root, SLUG, { look: "navy", data, cache: join(root, "cache"), kit: join(root, "kit"), studio, ...more }); };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "render-"));
  data = dataFolder();
  writeConcept(data, finishedConcept());
  here = join(root, "episodes", SLUG);
  const assets = join(root, "kit/assets/Navy-and-coral");
  for (const dir of [join(here, "assets"), assets, join(root, "kit/fonts")]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(root, "kit/tokens.css"), 'src: url("fonts/a.woff2")');
  color(join(assets, "navy-opening.mp4"), "320x180", 2);
  ff("-f", "lavfi", "-i", "color=red:s=320x180", "-frames:v", "1", join(assets, "navy-endscreen.jpg"));
  writeFileSync(join(here, "script.md"), SCRIPT);
  writeFileSync(join(here, "assets/1.pgm"), "P2\n2 2\n255\n1 0 0 0\n");
  color(join(here, "assets/2.mp4"), "320x180", 6);
  const entry = (file: string) => ({ file, title: file, creator: "", date: "", collection: "Library of Congress", source_url: "https://example.com", rights_statement: "Public domain", on_screen_credit: "Archive photo, Library of Congress", confirmed_by_user: false, ai_generated: false });
  writeJson(here, "rights.json", ["assets/1.pgm", "assets/2.mp4"].map(entry));
  writeJson(here, "assets-review.json", { "assets/1.pgm": { fit: "proves", why: "x" }, "assets/2.mp4": { fit: "scene", why: "x" } });
  writeProduction(root, SLUG, { concept: SLUG, link: "", script: { sha256: sha256(SCRIPT), approvedOn: "", approval: 1, said: "" }, confirmedAssets: [], stages: {}, approvals: { storyboard: null, video: null } });
  const options = { data, cache: join(root, "cache") };
  assert.deepEqual(storyboard(root, SLUG, SHOTS, options).problems, []);
  approveStoryboard(root, SLUG, "yes", options);
  narrate(root, SLUG, {
    draft: true, cache: options.cache,
    speak: (job) => { for (const { text, out } of job.lines) writeWav(out, { rate: 24000, samples: Int16Array.from({ length: Math.round((text.split(" ").length / 2.5) * 24000) }, (_, i) => 8000 * Math.sin(i / 20)) }); },
    align: (list) => { for (const job of list) writeFileSync(job.out, JSON.stringify({ wrong: null, words: job.text.split(" ").map((text, i) => ({ text, start: i / 2.5, end: (i + 0.9) / 2.5 })) })); },
  });
});

const timeline = () => JSON.parse(readFileSync(join(here, "timeline.json"), "utf8")) as VideoTimeline[];

test("a video and its Short are drawn by part, checked and saved, and nothing is drawn twice", async () => {
  const first = await go();
  assert.deepEqual([first.problems, first.made, first.draft], [[], 3, true]);
  assert.deepEqual(readdirSync(here).filter((f) => /^(render|captions|timeline)/.test(f)).sort(), ["captions-short-1.srt", "captions.srt", "render-short-1.mp4", "render.mp4", "timeline.json"]);
  const [video, short] = timeline();
  assert.deepEqual([video!.width, short!.width, short!.height], [1920, 1080, 1920]);
  video!.clips.reduce((at, c) => { assert.equal(c.from, at, "clips meet exactly"); return at + c.frames; }, 0);
  const film = video!.clips.find((c) => c.type === "film")!;
  assert.ok(film.start === 0 && film.film!.endsWith(".mp4") && !film.film!.startsWith("assets/"), "only the piece it needs is cut out");
  assert.ok(drawn.every((cut) => cut.clips[0]!.from === 0 && cut.css.includes('url("/public/fonts/')));
  const production = readProduction(root, SLUG)!;
  assert.ok(production.stages.render && production.look === "navy");
  writeProduction(root, SLUG, { ...production, approvals: { ...production.approvals, video: { said: "yes", date: "" } } });
  const again = await go({ look: undefined });
  assert.deepEqual([again.made, again.reused, drawn.length], [0, 3, 0]);
  assert.ok(readProduction(root, SLUG)!.approvals.video, "the same video keeps its approval");
});

test("a change redraws only its own part, and clears the video approval", async () => {
  await go();
  const shots = SHOTS.map((s, i) => (i === 3 ? { ...s, text: ["Two people"] } : s));
  storyboard(root, SLUG, shots, { data, cache: join(root, "cache") });
  await assert.rejects(go(), /hasn't approved this storyboard/);
  approveStoryboard(root, SLUG, "yes", { data, cache: join(root, "cache") });
  const result = await go();
  assert.deepEqual([result.made, result.reused, readProduction(root, SLUG)!.approvals.video], [1, 2, null]);
});

test("it stops without narration, a current script or a look", async () => {
  await assert.rejects(go({ look: "plaid" as "navy" }), /navy, torn or press/);
  const timings = JSON.parse(readFileSync(join(here, "timings.json"), "utf8"));
  writeJson(here, "timings.json", { ...timings, script: "old" });
  await assert.rejects(go(), /changed since it was narrated/);
  writeJson(here, "timings.json", { ...timings, videos: { Video: { ...timings.videos.Video, audio: "/nowhere.wav" } } });
  await assert.rejects(go(), /sound files are gone/);
});

test("stills make one frame for every clip, and a sample leaves the episode alone", async () => {
  assert.equal((await go({ mode: "stills" })).files.length, 1 + 6);
  assert.equal((await go({ mode: "sample" })).made, 1);
  assert.ok(!existsSync(join(here, "render.mp4")) && !existsSync(join(here, "timeline.json")));
});

test("a slice starts from zero and keeps only what's in it", async () => {
  await go({ mode: "full" });
  const whole = { ...timeline()[0]!, css: "" };
  const [first, second] = parts(whole);
  assert.equal(first![1], second![0]);
  const cut = slice(whole, ...second!);
  assert.ok(cut.clips[0]!.from === 0 && cut.frames === second![1] - second![0] && cut.captions.every((c) => c.from >= 0 && c.to <= cut.frames));
});

test("planted faults are caught", async () => {
  await go();
  const [video] = timeline();
  const words = "The house came by train. It was built in 1920. Two people drew it.";
  const good = join(here, "render.mp4"), bad = join(root, "bad.mp4");
  const problems = (want = video!, said = words) => checkVideo(bad, want, said).join("\n");
  const fault = (...args: string[]) => ff("-i", good, ...args, "-preset", "ultrafast", bad);
  assert.deepEqual(checkVideo(good, video!, words), []);
  fault("-vf", "drawbox=c=black:t=fill:enable='between(t,1,2)'", "-c:a", "copy");
  assert.match(problems(), /Black from 0:01\.0 to 0:02/);
  fault("-c:v", "copy", "-af", "volume=0:enable='between(t,0,4)'");
  assert.match(problems(), /Nobody speaks from 0:00/);
  fault("-c:v", "copy", "-af", "volume=-12dB");
  assert.match(problems(), /LUFS/);
  fault("-c:v", "copy", "-af", "volume=14dB");
  assert.match(problems(), /loudest moment/);
  fault("-c", "copy", "-t", "3");
  assert.match(problems(), /long, not/);
  fault("-vf", "scale=640:360,fps=25", "-an");
  assert.match(problems(), /640x360[\s\S]*25\.00 frames[\s\S]*no sound/);
  fault("-c", "copy");
  assert.match(problems(video!, `${words} Another line.`), /captions don't match/);
});
