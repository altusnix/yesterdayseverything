import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import { readProduction, writeProduction } from "../shared/production.ts";
import { approveStoryboard, storyboard } from "../timeline/storyboard.ts";
import { checkVideo } from "./check.ts";
import { SHOTS, SLUG, data, drawn, ff, go, here, root, setUp, timeline } from "./fixtures.ts";
import { parts, slice } from "./index.ts";

beforeEach(setUp);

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
  assert.match(problems(), /No sound from 0:00/);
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

