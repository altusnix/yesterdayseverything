import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { finishedConcept, writeConcept } from "../../skills/concept-collector/scripts/fixtures.ts";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import { SLUG, data, ff, go, here, root, setUp, timeline } from "../render/fixtures.ts";
import { readProduction } from "../shared/production.ts";
import { makeThumbs } from "../thumbs/make.ts";
import type { Job, Option } from "../thumbs/make.ts";
import type { VideoTimeline } from "../timeline/timeline.ts";
import { markPart, partStates, saveQa } from "./parts.ts";
import { adBreaks, approveVideo, packageVideo, saveVideo, videoStatus } from "./package.ts";
import { titles } from "./titles.ts";

beforeEach(setUp);

test("titles are checked, and only Robyn picks them", () => {
  const long = "Who really drew the plans for the house that came to town by train";
  const pick = ["Who drew the house that came by train?", "A whole house, delivered in one boxcar", long];
  assert.throws(() => titles(root, SLUG, { pick, data }), /Robyn picks/);
  assert.throws(() => titles(root, SLUG, { pick: [...pick.slice(0, 2), "x".repeat(70)], said: "ok", data }), /under 70/);
  assert.throws(() => titles(root, SLUG, { pick: [...pick.slice(0, 2), "THE HOUSE THAT CAME BY TRAIN"], said: "ok", data }), /capitals/);
  const saved = titles(root, SLUG, { pick, said: "those three", data });
  assert.deepEqual([saved.main, readProduction(root, SLUG)!.titles!.fresh.length], [pick[0], 3]);
  assert.match(saved.options.find((o) => o.title === long)!.notes.join(), /cut it off/);
});

const ideas = (): Option[] => [1, 3, 4].map((asset, i) => ({ asset, word: ["BOXCAR", "WHO DREW IT", "1920"][i]!, why: "x" }));
const pictures = () => {
  for (const n of [3, 4]) ff("-f", "lavfi", "-i", `color=blue:s=64x${n * 16}`, "-frames:v", "1", join(here, `assets/${n}.jpg`));
  ff("-f", "lavfi", "-i", "color=red:s=64x64", "-frames:v", "1", join(here, "assets/5.jpg"));
  const all = JSON.parse(readFileSync(join(here, "rights.json"), "utf8"));
  writeJson(here, "rights.json", [{ ...all[0], file: "assets/5.jpg", source_url: "https://example.com/5" }, all[1], ...[3, 4].map((n) => ({ ...all[0], file: `assets/${n}.jpg` })), all[0]]);
  writeJson(here, "assets-review.json", Object.fromEntries(["5.jpg", "3.jpg", "4.jpg", "1.pgm", "2.mp4"].map((f) => [`assets/${f}`, { fit: "proves", why: "x" }])));
};
const thumbs = (options: Option[], draw = (_: string, job: Job) => { for (const t of job.thumbs) ff("-f", "lavfi", "-i", "color=green:s=1280x720", "-frames:v", "1", t.out); }) => makeThumbs(root, SLUG, options, { data, cache: join(root, "cache"), kit: join(root, "kit"), look: "navy", draw });

test("thumbnails have to be three, short, different and real", () => {
  pictures();
  const fails = (change: (o: Option[]) => void, why: RegExp) => { const o = ideas(); change(o); assert.throws(() => thumbs(o), why); };
  fails((o) => o.pop(), /three options/);
  fails((o) => { o[0]!.small = "A HOUSE THAT CAME"; }, /most is 4/);
  fails((o) => { o[1]!.asset = 1; }, /same picture/);
  fails((o) => { o[1]!.word = "BOXCAR"; }, /same words/);
  fails((o) => { o[0]!.cutout = true; }, /no clear background/);
  fails((o) => { o[0]!.asset = 2; }, /isn't a photo/);
  fails((o) => { o[0]!.word = "HOUSE"; }, /repeats the title/);
  assert.equal(thumbs(ideas()).files.length, 3);
});

test("a video is packaged, approved and saved once, and every shortcut is refused", async () => {
  const to = join(root, "Videos");
  const ready = () => packageVideo(root, SLUG, { data, details: { next: "None yet", question: "Who do you believe?", shorts: { "Short 1": "The house in the boxcar" } } });
  assert.match(ready().blocking.join("\n"), /isn't built yet[\s\S]*three titles[\s\S]*three thumbnails/);
  const first = await go();
  assert.ok(first.draft);
  titles(root, SLUG, { pick: ["Who drew the house that came by train?", "A whole house, delivered in one boxcar", "Two people, one plan and a missing letter"], said: "those", data });
  pictures();
  thumbs(ideas());
  assert.match(ready().blocking.join("\n"), /stand-in voice/);

  // The same narration, now in Robyn's voice.
  const timings = JSON.parse(readFileSync(join(here, "timings.json"), "utf8"));
  writeJson(here, "timings.json", { ...timings, voice: "robyn" });
  assert.match(ready().blocking.join("\n"), /changed since the video was built/);
  assert.deepEqual((await go()).problems, []);
  assert.match(ready().blocking.join("\n"), /video-qa hasn't checked this build/);
  saveQa(root, SLUG, "fail", ["A label is cut off"]);
  assert.match(ready().blocking.join("\n"), /found things to fix/);
  assert.throws(() => markPart(root, SLUG, "video", true, { data }), /isn't ready to approve/);
  saveQa(root, SLUG, "pass", []);
  const made = ready();
  assert.deepEqual(made.blocking.filter((b) => !/chapter|second line|doesn't list/.test(b)), []);
  const c = finishedConcept();
  c.sections.description!.text = "A house came by train.\n\nTwo people said they drew it.\n\nChapters\n00:00 The train\n[chapter time] The plan\n\nSources\nhttps://example.com/S1\nhttps://example.com/S2\nhttps://example.com/S3\n\nAbout this video: x";
  writeConcept(data, c);
  assert.match(ready().blocking.join("\n"), /three or more[\s\S]*under 10 seconds/, "chapters have YouTube's own rules");
  c.sections.description!.text = "A house came by train.\n\nTwo people said they drew it.\n\nChapters\n00:00 The train\n[chapter time] The plan\n[chapter time] The letter\n\nSources\nhttps://example.com/S1\nhttps://example.com/S2\nhttps://example.com/S3\n\nAbout this video: x";
  writeConcept(data, c);
  writeJson(here, "timeline.json", timeline().map((v, i) => (i ? v : { ...v, frames: 1800, chapters: [0, 20, 41].map((at) => ({ name: "x", at })) })));
  assert.deepEqual(ready().blocking, []);
  assert.match(readFileSync(join(here, "description.txt"), "utf8"), /00:00 The train\n00:20 The plan\n00:41 The letter/);
  const approve = (said: string, n: number) => () => approveVideo(root, SLUG, said, n, { data });
  const save = () => saveVideo(root, SLUG, { data, videos: to });
  assert.throws(save, /hasn't approved/);
  assert.throws(approve("", 2), /own words/);
  assert.throws(approve("love it", 4), /1, 2 or 3/);
  packageVideo(root, SLUG, { data });
  writeConcept(data, { ...c, sections: { ...c.sections, description: { ...c.sections.description!, text: c.sections.description!.text.replace("The letter", "The note") } } });
  assert.throws(approve("love it", 2), /changed since Robyn saw it/);
  markPart(root, SLUG, "video", true, { data });
  assert.equal(partStates(root, SLUG).video, "needs-approval");
  approve("love it", 2)();
  assert.equal(partStates(root, SLUG).video, "accepted");
  assert.match(videoStatus(root, SLUG).next, /videos save/);

  mkdirSync(to);
  writeFileSync(join(to, `${SLUG}.mp4`), "an older video");
  assert.throws(save, /already there and different/);
  assert.equal(readFileSync(join(to, `${SLUG}.mp4`), "utf8"), "an older video");
  assert.deepEqual(readdirSync(to), [`${SLUG}.mp4`], "nothing else was copied");
  const fresh = join(root, "Fresh");
  const files = saveVideo(root, SLUG, { data, videos: fresh });
  assert.ok(files.every((f) => existsSync(f)) && files.includes(join(fresh, SLUG, "thumbnail.jpg")));
  assert.match(videoStatus(root, SLUG).next, /^Nothing/);
});

test("ad breaks fall between parts, never early, late or close together", () => {
  const video = { frames: 1500 * 30, rests: [[30, 34], [200, 203], [260, 263], [500, 503], [1000, 1003], [1450, 1460]] } as unknown as VideoTimeline;
  assert.deepEqual(adBreaks(video), [200, 500, 1000]);
  assert.deepEqual(adBreaks({ ...video, frames: 400 * 30 }), []);
});
