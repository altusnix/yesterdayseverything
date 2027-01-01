import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { tempDir } from "../../skills/concept-collector/scripts/fixtures.ts";
import { loadLibrary, readMarks } from "../../skills/concept-collector/scripts/library.ts";
import { KIT_FILES, buildSite } from "../../skills/concept-collector/scripts/site.ts";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import type { VideoRecord } from "../../skills/concept-collector/scripts/video.ts";
import { SLUG, data, here, root, setUp } from "../render/fixtures.ts";
import { readProduction, writeProduction } from "../shared/production.ts";
import { markUsed, record } from "./record.ts";

beforeEach(setUp);
const saved = () => JSON.parse(readFileSync(join(here, "record.json"), "utf8")) as VideoRecord;

test("every step is logged once, and a look adds nothing", () => {
  assert.equal(record(root, "nobody", "x"), false, "nothing is written for an episode that hasn't started");
  record(root, SLUG, "Checked the pictures", { missing: ["letter: The missing letter"] });
  record(root, SLUG, `Saved to ${homedir()}/Desktop`);
  assert.equal(record(root, SLUG, null), false, "nothing changed");
  const r = saved();
  assert.deepEqual(r.log.map((e) => e.what), ["Checked the pictures", "Saved to ~/Desktop"]);
  assert.match(r.log[0]!.time, /^\d\d:\d\d$/);
  assert.deepEqual(r.missing, ["letter: The missing letter"], "it's kept until the next check");
  assert.deepEqual([r.approvals.length, r.approvals[0]!.what, r.approvals[0]!.said], [1, "Storyboard", "yes"]);
  assert.deepEqual(r.pictures.map((p) => p.shots), [2, 1]);
  assert.ok(r.shots > 0);
  assert.ok(r.lengths.length === 2 && r.lengths.every((l) => l.draft));
});

test("the concept's page shows the video, escaped, and a damaged record never breaks the site", () => {
  const kit = tempDir(), site = tempDir();
  for (const file of KIT_FILES) { mkdirSync(join(kit, file, ".."), { recursive: true }); writeFileSync(join(kit, file), "kit"); }
  const production = readProduction(root, SLUG)!;
  writeProduction(root, SLUG, { ...production, thumb: 1, approvals: { ...production.approvals, video: { said: "love <b>it</b>", date: "2026-01-02" } } });
  mkdirSync(join(here, "thumbs"), { recursive: true });
  writeFileSync(join(here, "thumbs/option-1.jpg"), "picture");
  writeJson(here, "thumbs/options.json", [{ file: "thumbs/option-1.jpg", word: "BOXCAR", why: "The car" }]);
  writeJson(join(root, "episodes"), "storyboard-edits.json", [{ n: 1, date: "2026-01-02", episode: SLUG, said: "less <i>zoom</i>", changes: ["Line 1: camera"], rule: "Hold still" }, { n: 2, date: "2026-01-02", episode: "another", said: "other one", changes: [], rule: "x" }]);
  record(root, SLUG, "Made three thumbnails");
  const episodes = join(root, "episodes");
  const build = () => buildSite({ data, site, kit, episodes });
  build();
  const html = readFileSync(join(site, "housing", SLUG, "video.html"), "utf8");
  for (const words of [/love &lt;b&gt;it/, /Made three thumbnails/, /Picked/, /Stand-in voice/, /storyboard\.html">See the storyboard/]) assert.match(html, words);
  assert.ok(existsSync(join(site, "site-files/videos", `${SLUG}-1.jpg`)));
  assert.match(readFileSync(join(site, "logs.html"), "utf8"), /Videos in progress/);
  const tab = readFileSync(join(site, "housing", SLUG, "storyboard.html"), "utf8");
  for (const words of [/Approved by Robyn/, /class="board" data-theme/, /The house came by train/, /less &lt;i&gt;zoom/, /For every storyboard:<\/b> Hold still/]) assert.match(tab, words);
  assert.ok(!tab.includes("other one"), "another concept's changes stay on its own page");
  const pictures = [...tab.matchAll(/src="(\.\.\/\.\.\/site-files\/videos\/[^"]+-board-\d+\.png)"/g)].map((m) => m[1]!);
  assert.ok(pictures.length && pictures.every((p) => existsSync(join(site, "housing", SLUG, p))) && !tab.includes('src="board/'));
  writeFileSync(join(here, "record.json"), "{broken");
  build();
  assert.match(readFileSync(join(site, "housing", SLUG, "video.html"), "utf8"), /No video started yet/);
  assert.match(readFileSync(join(site, "housing", SLUG, "storyboard.html"), "utf8"), /No storyboard yet/);
});

test("pictures in a saved video are marked Used in the library, and Robyn's other marks stay", () => {
  const library = tempDir();
  const home = join(library, "Search history");
  mkdirSync(join(home, "runs/r1"), { recursive: true });
  const row = (uid: string) => ({ uid, title: uid, creator: "", date: "", collection: "", url: "", rights: "", status: "use", kind: "image", uses: [], width: 1, height: 1, found_by: [] });
  writeJson(join(home, "runs/r1"), "run.json", { id: "r1", at: "", episode: "A made-up house", playlist: "Housing", concept: { slug: SLUG }, results: [row("one"), row("other")] });
  writeJson(home, "history.json", { runs: ["r1"], items: { one: { saved_as: "Housing/1.pgm" }, other: { saved_as: "Housing/9.pgm" } } });
  writeJson(home, "marks.json", { [SLUG]: { one: { star: true } } });
  assert.deepEqual(markUsed(root, SLUG, library), ["2.mp4"], "one that isn't there is named");
  const marks = readMarks(library)[SLUG]!;
  assert.ok(marks.one!.star && marks.one!.used && !marks.other);
  assert.equal(loadLibrary(library).filter((a) => a.mark.used).length, 1);
});
