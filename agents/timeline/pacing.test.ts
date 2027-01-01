import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pace, sameness } from "./pacing.ts";
import type { Look } from "./pacing.ts";
import { splitRun } from "./timeline.ts";

const look = (shot: number, seconds: number, more: Partial<Look> = {}): Look => ({ shot, key: `p${shot}`, seconds, still: true, words: 0, ...more });

test("the first minute moves faster than the rest", () => {
  assert.match(pace([look(1, 9)]).join(), /first minute/);
  assert.deepEqual(pace([...Array.from({ length: 10 }, (_, i) => look(i + 1, 6)), look(11, 11)]), []);
  assert.match(pace([look(1, 13)]).join(), /most is 12/);
});
test("a minute with nothing new is caught once", () => {
  const same = Array.from({ length: 14 }, (_, i) => look(i + 1, 5, { key: `p${i % 2}` }));
  assert.equal(pace(same).filter((p) => /nothing new/.test(p)).length, 1);
});
test("words and maps stay up long enough, and cards are left alone", () => {
  assert.match(pace([look(1, 3, { still: false, words: 10 })]).join(), /about 4 seconds to read twice/);
  assert.match(pace([look(1, 4, { still: false, words: 2, map: 3 })]).join(), /about 6 seconds to follow/);
  assert.deepEqual(pace([look(1, 1, { still: false, words: 30, card: true })]), []);
});
test("b-roll changes land on words, and no picture flashes by", () => {
  assert.deepEqual(splitRun(180, 3, [0, 55, 66, 117]), [0, 55, 117]);
  assert.deepEqual(splitRun(180, 3, []), [0, 60, 120]);
  const at = splitRun(150, 3, [45, 52, 60, 99, 110]);
  assert.ok([...at, 150].slice(1).every((x, i) => x - at[i]! >= 36));
});
test("a storyboard that copies a recent one is noticed", () => {
  const root = mkdtempSync(join(tmpdir(), "same-"));
  const shots = ["photo", "timeline", "photo", "opening", "chapter", "film", "photo", "quote", "photo"].map((type) => ({ type }));
  mkdirSync(join(root, "episodes/before"), { recursive: true });
  writeFileSync(join(root, "episodes/before/storyboard.json"), JSON.stringify({ shots }));
  assert.match(sameness(root, "now", shots).join(), /same kinds of shot.*before/);
  assert.match(sameness(root, "now", [{ type: "film" }, ...shots]).join(), /90% of its shot order/);
  assert.deepEqual(sameness(root, "now", ["film", "b-roll", "drawn-map", "opening", "chapter", "document", "b-roll", "comparison", "film"].map((type) => ({ type }))), []);
  assert.deepEqual(sameness(root, "before", shots), [], "it's never compared with itself");
});
