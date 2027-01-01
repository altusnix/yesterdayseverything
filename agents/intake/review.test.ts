import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { dataFolder, finishedConcept, script, writeConcept } from "../../skills/concept-collector/scripts/fixtures.ts";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import { writeProduction } from "../shared/production.ts";
import { reviewAssets } from "./review.ts";
import type { Mark } from "./review.ts";

// A made-up episode in a temporary folder.
const SLUG = "a-made-up-house";
let root = "", data = "", here = "";
const image = (gray: number) => Buffer.from(`P2\n2 2\n255\n${`${gray} `.repeat(4)}\n`);
const look = (marks?: Record<string, Mark>) => reviewAssets(root, SLUG, { marks, data, cache: join(root, "cache") });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "review-"));
  data = dataFolder();
  writeConcept(data, finishedConcept());
  here = join(root, "episodes", SLUG);
  mkdirSync(join(here, "assets"), { recursive: true });
  writeProduction(root, SLUG, { concept: SLUG } as Parameters<typeof writeProduction>[2]);
  writeFileSync(join(here, "script.md"), script());
  const files: [string, Buffer][] = [["a.pgm", image(100)], ["b.pgm", image(100)], ["c.pgm", image(200)], ["broken.jpg", Buffer.from("not a picture")]];
  for (const [name, bytes] of files) writeFileSync(join(here, "assets", name), bytes);
  writeJson(here, "rights.json", [...files.map(([n]) => n), "gone.jpg"].map((n) => ({ file: `assets/${n}`, title: `<b>${n}</b>`, width: n === "c.pgm" ? 4000 : 640, height: 480 })));
});

test("files that won't open, copies and small pictures are caught", () => {
  const { items } = look();
  assert.deepEqual(items.map((i) => !!i.thumb), [true, true, true, false, false]);
  assert.deepEqual(items[1]!.problems, ["The same file as No. 1", "Small (640x480), so it can't fill the screen sharply"]);
  assert.deepEqual(items[2]!.problems, []);
  assert.ok(items[3]!.problems.includes("It won't open") && items[4]!.problems.includes("It won't open"));
});

test("marks are kept, and gaps come from the asset list and the script", () => {
  const empty = look();
  assert.deepEqual(empty.wanted.map((w) => [w.term, w.found]), [["house plan", []]]);
  look({ 1: { fit: "proves", why: "The plan", item: "house plan", parts: ["Chapter 1", "Short 2"] }, 2: { fit: "off", why: "A copy", item: "house plan", parts: ["Chapter 1"] }, 4: { fit: "proves", why: "Broken", item: "house plan" } });
  assert.deepEqual(empty.waiting.slice(0, 2), ["5 not looked at yet", "missing from the asset list: house plan"]);
  const again = look({ 3: { fit: "scene", why: "The street", parts: ["Chapter 1"] } });
  assert.deepEqual(again.wanted[0]!.found, [1], "off topic and broken files cover nothing");
  assert.deepEqual(again.parts.find((p) => p.name === "Chapter 1"), { name: "Chapter 1", proves: 1, scene: 1, wanted: 20 });
  assert.deepEqual(again.parts.find((p) => p.name === "Ending"), { name: "Ending", proves: 0, scene: 0, wanted: 7 });
  assert.equal(again.items.filter((i) => !i.mark).length, 1);
  const page = readFileSync(again.page, "utf8");
  assert.ok(page.includes("&lt;b&gt;a.pgm") && !page.includes("<b>a.pgm"));
});

test("a bad mark changes nothing", () => {
  writeJson(here, "rights.json", ["a.pgm", "b.pgm"].map((n) => ({ file: `assets/${n}`, title: n === "a.pgm" ? "Filler: snow" : n })));
  const ok: Mark = { fit: "scene", why: "Fine" };
  for (const [bad, why] of [[{ 9: ok }, /no No\. 9/], [{ 1: { ...ok, fit: "proves" } }, /is filler/], [{ 1: { ...ok, fit: "great" } }, /needs a fit/], [{ 1: { ...ok, why: " " } }, /short why/], [{ 1: { ...ok, item: "barn" } }, /isn't on the asset list/], [{ 1: { ...ok, parts: ["Chapter 9"] } }, /no Chapter 9/]] as [Record<string, Mark>, RegExp][]) {
    assert.throws(() => look({ 2: ok, ...bad }), why);
  }
  assert.ok(look().items.every((i) => !i.mark));
});
