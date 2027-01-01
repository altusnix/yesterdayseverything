import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import { probe } from "../render/check.ts";
import { SLUG, ff, go, here, root, setUp, timeline } from "../render/fixtures.ts";
import { captionProblems, report, unlabeled, watch } from "./qa.ts";

test("captions that flash by, run too fast or overlap are caught", () => {
  const caption = (from: number, to: number, text = "A few words") => ({ from, to, text });
  assert.deepEqual(captionProblems([caption(0, 60), caption(60, 120)], 120), []);
  assert.match(captionProblems([caption(0, 15)], 120)[0]!, /up for 0\.5 seconds/);
  assert.match(captionProblems([caption(0, 30, "x".repeat(40))], 120)[0]!, /40 letters a second/);
  assert.match(captionProblems([caption(0, 60), caption(50, 120)], 120)[0]!, /overlaps/);
  assert.match(captionProblems([caption(0, 130)], 120)[0]!, /past the end/);
});

test("a finished video gives a frame from every clip, and nothing in the episode changes", async () => {
  setUp();
  const cache = join(root, "cache");
  assert.throws(() => watch(root, SLUG, { cache }), /no finished video/);
  await go();
  const state = () => readdirSync(here, { recursive: true, encoding: "utf8" }).sort().map((f) => `${f} ${statSync(join(here, f)).mtimeMs}`);
  const before = state();
  const list = watch(root, SLUG, { cache });
  const text = report(list, join(cache, SLUG, "qa/guide.txt"));
  assert.deepEqual(state(), before);
  assert.deepEqual(list.map((w) => w.name), ["Video", "Short 1"]);
  const [video, short] = list;
  assert.deepEqual([...new Set(video!.frames.map((f) => f.clip))], timeline()[0]!.clips.map((_, i) => i + 1));
  for (const w of list) for (const f of [...w.sheets, ...w.frames.map((x) => x.file)]) assert.ok(existsSync(f), f);
  assert.equal(probe(video!.sheets[0]!).width, 1600 + 8);
  assert.ok(short!.frames[0]!.caption.length > 0);
  assert.match(text, /label: Archive photo, Library of Congress/);
  assert.equal(readFileSync(join(cache, SLUG, "qa/guide.txt"), "utf8"), text);
  assert.ok(!list.flatMap((w) => w.problems).some((p) => /aren't the ones|has changed since/.test(p)));

  // Planted faults: a missing credit, quiet sound and a file swapped after the build.
  const broken = timeline();
  broken[0]!.clips.find((c) => c.picture)!.labels = [];
  assert.equal(unlabeled(broken[0]!).length, 1);
  writeJson(here, "timeline.json", broken);
  ff("-i", join(here, "render.mp4"), "-c:v", "copy", "-af", "volume=-12dB", join(root, "quiet.mp4"));
  ff("-i", join(root, "quiet.mp4"), "-c", "copy", join(here, "render.mp4"));
  const problems = watch(root, SLUG, { cache })[0]!.problems.join("\n");
  assert.match(problems, /aren't the ones/);
  assert.match(problems, /LUFS/);
  assert.match(problems, /no credit or label/);
});
