import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import type { Studio } from "../../render/src/draw.ts";
import { ffprobe } from "../shared/ffmpeg.ts";
import { approveStoryboard, storyboard } from "../timeline/storyboard.ts";
import type { Shot } from "../timeline/storyboard.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";
import { SHOTS, SLUG, data, ff, go, here, root, setUp, studio, timeline } from "./fixtures.ts";
import { envelope, loudness, planMusic, stretches, tracks } from "./sound.ts";

beforeEach(setUp);

/** Saves new shots, approves them, and gives the episode a music folder. */
const restage = (shots: Shot[]) => {
  const options = { data, cache: join(root, "cache") };
  assert.deepEqual(storyboard(root, SLUG, shots, options).problems, []);
  approveStoryboard(root, SLUG, "yes", options);
};
const addMusic = () => {
  const dir = join(root, "music");
  mkdirSync(dir, { recursive: true });
  ff("-f", "lavfi", "-i", "sine=f=300:d=3", "-ac", "2", join(dir, "a.wav"));
  ff("-f", "lavfi", "-i", "sine=f=500:d=3", join(dir, "b.wav"));
  writeJson(dir, "rights.json", [{ file: "a.wav", title: "Calm", creator: "Someone", collection: "YouTube Audio Library", source_url: "https://example.com/a", rights_statement: "CC BY 4.0", ai_generated: false, confirmed_by_user: false }]);
  return dir;
};

test("b-roll, a beat, a dissolve and an early voice all keep sound and picture together", async () => {
  const [house, year, opening, chapter, film, short] = SHOTS;
  restage([house!, { ...year!, into: "dissolve", beat: 1 }, opening!, { type: "b-roll", seconds: 4, cuts: [{ asset: 2 }, { asset: 1, crop: [0, 0, 0.5, 0.5] }], why: "Room" }, chapter!, film!, short!]);
  const music = addMusic();
  planMusic(root, SLUG, [{ line: 3, track: "a.wav", why: "The story settles" }], music);
  const result = await go({ music });
  assert.deepEqual(result.problems, []);
  const [video] = timeline();
  const [first, second, , one, two] = video!.clips;
  assert.ok(second!.dissolve && first!.frames > 75, "the first picture holds through the quiet before the next line");
  assert.deepEqual([one!.type, two!.type, two!.crop, one!.frames + two!.frames], ["film", "photo", [0, 0, 0.5, 0.5], 120]);
  video!.clips.reduce((at, c) => { assert.equal(c.from, at, "clips meet exactly"); return at + c.frames; }, 0);
  assert.ok(Math.abs(loudness(["-i", join(here, "render.mp4")]) + 14) < 1.5);
  const [s] = stretches(video!, { cues: [{ line: 3, track: "a.wav", why: "" }] });
  assert.ok(Math.abs(s!.from - one!.from / 30 + 2) < 0.001, "music starts with the cards that lead into its line");
});

test("music stops at its line, and keeps playing through the quiet section before it", () => {
  const video = { frames: 900, starts: { 1: 0, 5: 10 }, stops: { 1: 0, 5: 17 } } as unknown as VideoTimeline;
  const cues = [{ line: 1, track: "a.wav", why: "" }, { line: 5, track: null, why: "" }];
  assert.deepEqual(stretches(video, { cues }), [{ track: "a.wav", from: 0, to: 17 }]);
  assert.equal(stretches(video, { cues: [cues[0]!, { line: 5, track: "b.wav", why: "" }] })[0]!.to, 10, "a new track comes in with the cards");
});

test("b-roll with no narration and no music is caught as silence", async () => {
  const [house, year, opening, chapter, film, short] = SHOTS;
  restage([house!, year!, opening!, { type: "b-roll", seconds: 4, cuts: [{ asset: 2 }, { asset: 1 }], why: "Room" }, chapter!, film!, short!]);
  assert.match((await go()).problems.join(), /No sound from .*needs music/);
});

test("music sits under the voice, rises between parts and stops for the key line", () => {
  const video = { frames: 600, rests: [[10, 14]], drops: [[15, 18]] } as unknown as VideoTimeline;
  const level = envelope(video, { track: "", from: 0, to: 20 });
  const db = (s: number) => Math.round(20 * Math.log10(level[s * 100]!));
  assert.deepEqual([db(5), db(12), level[1650]], [-20, -8, 0]);
  assert.ok(level[0]! < 0.06 && level.every((x, i) => !i || Math.abs(x - level[i - 1]!) < 0.01), "it never jumps");
});

test("music needs its rights logged, in the order of the script", () => {
  const music = addMusic();
  assert.deepEqual([tracks(music).use.length, tracks(music).problems], [1, ["b.wav: isn't in rights.json"]]);
  const plan = (line: number, track: string | null) => () => planMusic(root, SLUG, [{ line, track, why: "x" }], music);
  assert.throws(plan(1, "b.wav"), /rights logged/);
  assert.throws(plan(99, "a.wav"), /no line 99/);
  assert.throws(() => planMusic(root, SLUG, [{ line: 3, track: "a.wav", why: "x" }, { line: 1, track: null, why: "x" }], music), /order of the script/);
});

test("a rough version plays every still with the sound, and leaves the episode alone", async () => {
  const jpeg = async (): Promise<Studio> => ({ ...(await studio()), still: async (cut, _, out) => { ff("-f", "lavfi", "-i", `color=red:s=${cut.width / 2}x${cut.height / 2}`, "-frames:v", "1", out); } });
  const { files } = await go({ mode: "rough", studio: jpeg });
  const { frames } = await go().then(() => timeline()[0]!);
  const seconds = Number(execFileSync(ffprobe(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", files[0]!], { encoding: "utf8" }));
  assert.ok(files.length === 2 && Math.abs(seconds - frames / 30) < 0.1);
});

