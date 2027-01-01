import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { dataFolder, finishedConcept, writeConcept } from "../../skills/concept-collector/scripts/fixtures.ts";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import { credits, license, onScreen } from "../metadata/credits.ts";
import type { Credited } from "../metadata/credits.ts";
import { readProduction, sha256, writeProduction } from "../shared/production.ts";
import { readEdits, rules } from "./edits.ts";
import { approveStoryboard, numberLines, storyboard } from "./storyboard.ts";
import type { Shot } from "./storyboard.ts";

// A made-up episode in a temporary folder.
const SLUG = "a-made-up-house";
const SCRIPT = "## Cold open\n\nThe house came by train [S1]. It was built in 1920 [S1].\n\n## Chapter 1: The plan\n\nTwo people drew it [S2] [S3].\n\n## Short 1\n\nIt came by train [S1].\n";
let root = "", data = "", here = "";
const board = (shots?: Shot[]) => storyboard(root, SLUG, shots, { data, cache: join(root, "cache") });
const good = (): Shot[] => [
  { type: "photo", lines: [1, 1], asset: 1, move: "slow zoom in", why: "The house" },
  { type: "timeline", lines: [2, 2], text: ["Built in 1920"], source: "S1", why: "The year" },
  { type: "chapter", text: ["The plan"], why: "New part" },
  { type: "document", lines: [3, 3], asset: 2, why: "The plan" },
  { type: "photo", lines: [4, 4], asset: 1, why: "The house" },
];
const entry = (n: number, more: Partial<Credited> = {}): Credited => ({
  file: `assets/${n}.pgm`, title: `Picture ${n}`, creator: `Maker ${n}`, date: "1920", collection: "Library of Congress, Prints", source_url: `https://example.com/${n}`,
  rights_statement: "No known restrictions on publication.", on_screen_credit: "Archive photo, Library of Congress", confirmed_by_user: false, ai_generated: false, ...more,
});
const save = (entries: Credited[]) => writeJson(here, "rights.json", entries);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "board-"));
  data = dataFolder();
  const c = finishedConcept();
  c.sections.description!.text = "A hook.\n\nWho built the house, and who only said so.\n\nSources\n1. https://example.com/S1\n2. https://example.com/S2\n3. https://example.com/S3\n\nAbout this video: narrated by an AI model of my voice.";
  writeConcept(data, c);
  here = join(root, "episodes", SLUG);
  mkdirSync(join(here, "assets"), { recursive: true });
  writeFileSync(join(here, "script.md"), SCRIPT);
  for (const n of [1, 2, 3, 4]) writeFileSync(join(here, `assets/${n}.pgm`), `P2\n2 2\n255\n${n} 0 0 0\n`);
  save([entry(1), entry(2, { rights_statement: "Creative Commons Attribution-Share Alike 4.0" }), entry(3), entry(4)]);
  writeJson(here, "assets-review.json", { "assets/1.pgm": { fit: "proves", why: "x" }, "assets/2.pgm": { fit: "scene", why: "x" }, "assets/3.pgm": { fit: "off", why: "x" } });
  writeProduction(root, SLUG, { concept: SLUG, link: "", script: { sha256: sha256(SCRIPT), approvedOn: "", approval: 1, said: "" }, confirmedAssets: [], stages: {}, approvals: { storyboard: null, video: null } });
});

test("lines are numbered, and each Short is its own video", () => {
  assert.deepEqual(numberLines(SCRIPT).map((l) => [l.n, l.video]), [[1, "Video"], [2, "Video"], [3, "Video"], [4, "Short 1"]]);
});

test("good shots are saved by file, with labels worked out", () => {
  const result = board(good());
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.shots.map((s) => s.label), ["Archive photo, Library of Congress", "Source: Made-up report S1", null, "Archive photo, Library of Congress, Maker 2, CC BY-SA 4.0", "Archive photo, Library of Congress"]);
  const saved = readFileSync(join(here, "storyboard.json"), "utf8");
  assert.ok(saved.includes("assets/1.pgm") && !saved.includes('"label"'));
  assert.ok(existsSync(result.page));
  assert.deepEqual(readdirSync(join(here, "board")).sort(), ["1.png", "2.png", "page.html"], "only the pictures it shows");
  save([entry(4), entry(1), entry(2), entry(3)]);
  assert.equal(board().shots[0]!.asset, "assets/1.pgm", "a new asset never shifts it");
});

const run = (more: Partial<Shot> = {}): Shot => ({ type: "b-roll", lines: [1, 2], cuts: [{ asset: 1 }, { asset: 2 }], why: "Quick looks at the house", ...more });
test("b-roll runs, close-ups and quiet sections are saved with every picture's label", () => {
  const [, , chapter, plan, short] = good();
  const shots = [run(), { type: "b-roll", seconds: 4, cuts: [{ asset: 1, crop: [0, 0, 0.5, 0.5] }, { asset: 1 }], why: "Room to breathe" } as Shot, chapter!, plan!, short!];
  const result = board(shots);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.shots[0]!.labels, ["Archive photo, Library of Congress", "Archive photo, Library of Congress, Maker 2, CC BY-SA 4.0"]);
  const saved = JSON.parse(readFileSync(join(here, "storyboard.json"), "utf8")) as { shots: Shot[] };
  assert.deepEqual([saved.shots[0]!.cuts![1]!.asset, saved.shots[0]!.seconds, saved.shots[1]!.seconds], ["assets/2.pgm", undefined, 4]);
  assert.match(credits(root, SLUG, { data }).description, /CC BY-SA 4\.0 \(.*\), panned and zoomed, shown in black and white/);
});

test("the storyboard reads like a director's: panels, arrows, sound, transitions and one theme", () => {
  const [house, year, chapter, plan, short] = good();
  board([{ ...house!, size: "WS", move: "zoom in" }, { ...year!, into: "dissolve", transition: "Years pass", beat: 1 }, chapter!, plan!, short!]);
  const html = () => readFileSync(join(here, "board/page.html"), "utf8");
  for (const words of [/data-theme="press"/, /Letterpress/, /Shot 1</, /Image, WS</, /class="move"/, /Push in/, /DISSOLVE TO: <span>Years pass\. 1 sec of quiet first/, /CUT TO:/, /END/, /class="sheet tall"/, /Page 1 of/]) assert.match(html(), words);
  const gap = good();
  gap[0] = { type: "gap", media: "video", lines: [1, 1], need: "The train", search: "boxcar 1920", why: "Nothing shows it" };
  board(gap);
  assert.match(html(), /Place for video: The train/);
});

test("the theme is Letterpress until it's changed here, and changing it needs a new yes", () => {
  board(good());
  const options = { data, cache: join(root, "cache") };
  approveStoryboard(root, SLUG, "yes", options);
  assert.equal(storyboard(root, SLUG, undefined, options).look, "press");
  assert.ok(readProduction(root, SLUG)!.approvals.storyboard, "looking changes nothing");
  storyboard(root, SLUG, undefined, { ...options, look: "torn" });
  assert.deepEqual([readProduction(root, SLUG)!.look, readProduction(root, SLUG)!.approvals.storyboard], ["torn", null]);
  assert.throws(() => storyboard(root, SLUG, undefined, { ...options, look: "pink" as "press" }), /themes are press/);
});

test("a change Robyn asks for is kept with its words, what changed and a rule for later", () => {
  board(good());
  const ask = (shots: Shot[] | undefined, asked: { said: string; rule?: string; onlyHere?: boolean; replaces?: number }) => storyboard(root, SLUG, shots, { data, cache: join(root, "cache"), asked });
  const next = good().map((s, i) => (i === 0 ? { ...s, move: "hold still" } : i === 4 ? { ...s, asset: 2 } : s));
  assert.throws(() => ask(next, { said: " ", rule: "x" }), /own words/);
  assert.throws(() => ask(next, { said: "too busy" }), /--rule/);
  assert.throws(() => ask(next, { said: "too busy", rule: "x", replaces: 9 }), /no rule 9/);
  assert.equal(readEdits(root).length, 0, "nothing is kept when it stops");
  const broken = good();
  broken.pop();
  ask(broken, { said: "shorter", rule: "x" });
  assert.equal(readEdits(root).length, 0, "nor when the shots don't pass");
  ask(next, { said: "too much zooming", rule: "Hold the first picture still" });
  assert.deepEqual(readEdits(root)[0]!.changes, ["Line 1: camera from slow zoom in to hold still", "Line 4: picture from Picture 1 to Picture 2"]);
  ask(undefined, { said: "a little is fine", rule: "Zoom slowly on the first picture", replaces: 1 });
  ask(good(), { said: "go back here", onlyHere: true });
  assert.deepEqual(rules(root).map((r) => [r.n, r.rule]), [[2, "Zoom slowly on the first picture"]]);
  assert.equal(readEdits(root).length, 3, "old ones stay in the log");
});

const faults: [string, (s: Shot[]) => void, RegExp][] = [
  ["a line has no shot", (s) => { s.splice(1, 1); }, /nothing covers lines 2 to 2/],
  ["the end has no shot", (s) => { s.pop(); }, /Nothing covers lines 4 to 4/],
  ["shots overlap", (s) => { s[1]!.lines = [1, 2]; }, /line 1 is already covered/],
  ["a shot crosses parts", (s) => { s.splice(1, 3, { ...s[1]!, lines: [2, 3] }); }, /one part of the script into the next/],
  ["lines are made up", (s) => { s[4]!.lines = [4, 9]; }, /aren't in the script/],
  ["an asset doesn't exist", (s) => { s[0]!.asset = 99; }, /no asset 99/],
  ["an asset is off topic", (s) => { s[0]!.asset = 3; }, /off topic/],
  ["an asset wasn't looked at", (s) => { s[0]!.asset = 4; }, /hasn't been looked at/],
  ["a photo is called film", (s) => { s[0]!.type = "film"; }, /isn't film/],
  ["a number is made up", (s) => { s[1]!.text = ["Built in 1921"]; }, /1921 isn't in the approved/],
  ["a quote is made up", (s) => { s[1]!.text = ["“built by hand”"]; }, /built by hand/],
  ["a quote's words changed", (s) => { s[1] = { type: "quote", lines: [2, 2], text: ["It was built by 1920"], source: "S1", why: "x" }; }, /quote's wording/],
  ["a number has no source", (s) => { delete s[1]!.source; }, /needs its source id/],
  ["a source is made up", (s) => { s[1]!.source = "S9"; }, /isn't one of the concept's sources/],
  ["a type is made up", (s) => { s[0]!.type = "hologram" as Shot["type"]; }, /isn't a shot type/],
  ["there's no reason", (s) => { s[0]!.why = ""; }, /needs a why/],
  ["b-roll has one cut", (s) => { s.splice(0, 2, run({ cuts: [{ asset: 1 }] })); }, /2 to 6 cuts/],
  ["b-roll flickers", (s) => { s.splice(0, 2, run({ cuts: [1, 2, 1, 2].map((asset) => ({ asset })) })); }, /The least is 1.5/],
  ["b-roll hides an off-topic picture", (s) => { s.splice(0, 2, run({ cuts: [{ asset: 1 }, { asset: 3 }] })); }, /off topic/],
  ["a quiet section has no length", (s) => { s.splice(2, 0, run({ lines: undefined })); }, /needs seconds, from 3 to 8/],
  ["a quiet section is in a Short", (s) => { s.splice(4, 0, run({ lines: undefined, seconds: 4 })); }, /before a line of the main video/],
  ["the video opens on a weak picture", (s) => { s[0]!.asset = 2; }, /opens here/],
  ["the opening film comes first", (s) => { s.unshift({ type: "opening", why: "x" }); }, /after the cold open/],
  ["a close-up leaves the picture", (s) => { s[0]!.crop = [0.8, 0, 0.5, 0.5]; }, /inside the picture/],
  ["a join follows a card", (s) => { s[3]!.into = "dissolve"; }, /right after a card/],
  ["a match cut has nothing to match", (s) => { s[1]!.into = "match"; }, /crop on both/],
  ["a join is made up", (s) => { s[1]!.into = "star-wipe" as "match"; }, /hard cut/],
  ["the first line has a beat", (s) => { s[0]!.beat = 1; }, /never the first one/],
  ["words go by too fast", (s) => { s[1]!.text = ["The house came by train. It was built in 1920. Two people drew it."]; }, /to read twice/],
  ["a gap says nothing", (s) => { s[0] = { type: "gap", lines: [1, 1], why: "x" }; }, /what picture is missing/],
  ["a gap doesn't say what goes there", (s) => { s[0] = { type: "gap", lines: [1, 1], need: "The train", search: "train", why: "x" }; }, /media: video or image/],
  ["a shot size is made up", (s) => { s[0]!.size = "HUGE" as "WS"; }, /isn't a shot size/],
];
for (const [name, change, why] of faults) test(`it isn't saved when ${name}`, () => {
  const shots = good();
  change(shots);
  assert.match(board(shots).problems.join("\n"), why);
  assert.ok(!existsSync(join(here, "storyboard.json")));
});

test("long stills, repeats and overuse are caught, and a Short counts on its own", () => {
  writeFileSync(join(here, "script.md"), `## Cold open\n\n${"word ".repeat(40)}end. ${"A b. ".repeat(4)}\n\n## Short 1\n\nOne.\n`);
  const photo = (n: number, asset: number): Shot => ({ type: "photo", lines: [n, n], asset, why: "x" });
  const { problems } = board([photo(1, 1), photo(2, 1), photo(3, 2), photo(4, 1), photo(5, 1), photo(6, 1)]);
  assert.deepEqual(problems, ["Shot 2: uses No. 1 twice in a row", "Shot 5: uses No. 1 more than 3 times in one video", "Shot 5: uses No. 1 twice in a row", "Shot 1: holds one picture for about 18 seconds. The most is 12"]);
});

test("approval needs Robyn's words, no gaps and passing checks, and new shots clear it", () => {
  const approve = (said: string) => approveStoryboard(root, SLUG, said, { data, cache: join(root, "cache") });
  const gap = good();
  gap[0] = { type: "gap", media: "image", lines: [1, 1], need: "The train", search: "boxcar 1920", why: "Nothing shows it" };
  assert.deepEqual(board(gap).gaps.length, 1);
  assert.throws(() => approve("yes"), /1 gaps/);
  board(good());
  assert.throws(() => approve(" "), /own words/);
  approve("love it");
  assert.equal(readProduction(root, SLUG)!.approvals.storyboard!.said, "love it");
  board(good());
  assert.ok(readProduction(root, SLUG)!.approvals.storyboard, "the same shots keep it");
  board(good().map((s, i) => (i ? s : { ...s, why: "Changed" })));
  assert.equal(readProduction(root, SLUG)!.approvals.storyboard, null);
  writeProduction(root, SLUG, { ...readProduction(root, SLUG)!, script: { sha256: "new", approvedOn: "", approval: 2, said: "" } });
  assert.match(board().problems[0]!, /script has changed/);
});

test("licenses are read from their usual wordings", () => {
  for (const [words, name] of [["CC BY 2.0", "CC BY 2.0"], ["Creative Commons Attribution-Share Alike 3.0", "CC BY-SA 3.0"], ["CC BY-SA 4.0", "CC BY-SA 4.0"], ["https://creativecommons.org/licenses/by-sa/2.5/", "CC BY-SA 2.5"], ["CC BY", "CC BY"]] as const) assert.equal(license(words)?.name, name);
  for (const words of ["CC0", "Public domain", "Pixabay Content License", "No known restrictions on publication."]) assert.equal(license(words), null);
  assert.equal(onScreen(entry(1, { ai_generated: true })), "AI reconstruction");
});

test("the description credits every source and only the pictures that are used", () => {
  assert.throws(() => credits(root, SLUG, { data }), /storyboard first/);
  board(good());
  const { description, problems, required, others } = credits(root, SLUG, { data });
  assert.deepEqual([problems, required, others], [[], 1, 1]);
  assert.ok(description.includes("Picture 2. Maker 2. 1920. Library of Congress, Prints. CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). https://example.com/2"));
  assert.ok(description.includes("Picture 1.") && !description.includes("Picture 3."));
  assert.ok(description.indexOf("Image and film credits") < description.indexOf("About this video:"));
});

test("a description that's too long keeps licensed credits and sources, and says so", () => {
  board(good());
  save([entry(1, { title: `<${"long ".repeat(990)}>` }), entry(2, { rights_statement: "CC BY 2.0" }), entry(3), entry(4)]);
  const result = credits(root, SLUG, { data });
  assert.ok(result.shortened && result.bytes <= 5000 && !/[<>]/.test(result.description));
  assert.ok(result.description.includes("Picture 2. Maker 2") && result.description.includes("Also from: Library of Congress") && result.description.includes("https://example.com/S3"));
  assert.match(readFileSync(join(here, "credits.md"), "utf8"), /long long/);
});

test("missing credit details are listed", () => {
  board(good());
  save([entry(1, { source_url: "" }), entry(2, { rights_statement: "CC BY", creator: "" }), entry(3), entry(4)]);
  writeFileSync(join(here, "script.md"), `${SCRIPT}\nMore [S4].\n`);
  assert.deepEqual(credits(root, SLUG, { data }).problems, ["Picture 1: no link to where it came from", "Picture 2: CC BY needs the creator's name", "Picture 2: the license version is missing, so it can't be linked"]);
});

test("a drawn map is checked, labeled and credited", () => {
  const map = { title: "The plan", places: [], regions: ["Ohio"], view: "Ohio" };
  const withMap = (more: Partial<Shot>): Shot[] => good().map((s, i) => (i === 1 ? { type: "drawn-map", lines: [2, 2], map, why: "Where it was", ...more } : s));
  assert.match(board(withMap({})).problems.join(), /Ohio isn't in the approved script/);
  assert.match(board(withMap({ map: undefined })).problems.join(), /needs its map/);
  assert.match(board(withMap({ map: { ...map, under: "In 1777" } })).problems.join(), /1777 isn't in the approved script/);
  writeFileSync(join(here, "script.md"), SCRIPT.replace("It was built in 1920", "It was built in Ohio in 1920"));
  const passed = board(withMap({ map: { ...map, modern: true } }));
  assert.deepEqual(passed.problems, []);
  assert.equal(passed.shots[1]!.label, "Source: Natural Earth and U.S. Census Bureau maps · Modern borders");
  assert.match(credits(root, SLUG, { data }).description, /Maps made with Natural Earth/);
});
