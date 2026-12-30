import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { dataFolder, finishedConcept, idea, script, writeConcept } from "../../skills/concept-collector/scripts/fixtures.ts";
import type { Concept } from "../../skills/concept-collector/scripts/schema.ts";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import { readBacklog } from "../shared/backlog.ts";
import { ROOT } from "../shared/env.ts";
import { moveEpisode, readEpisode } from "../shared/episode.ts";
import { readProduction, writeProduction } from "../shared/production.ts";
import { readScript } from "../shared/script.ts";
import { ownerOf, refusal } from "./assets.ts";
import type { AssetEntry } from "./assets.ts";
import { check, okFlag, start } from "./index.ts";

// Every concept, file and approval here is made up, and lives in a temporary folder.
const SLUG = "a-made-up-house";
const LINK = `http://localhost:8795/housing/${SLUG}/index.html`;
let root = "", data = "", assets = "";
const was = process.env.PIPELINE_ENABLED;

const concept = (change: (c: Concept) => void = () => {}): Concept => {
  const c = finishedConcept();
  c.approvals.script!.date = c.finished = "2027-01-04";
  c.history.push({ date: "2027-01-04", event: "Script approved: “yes, go”" });
  change(c);
  return c;
};
const entry = (file: string, more: Partial<AssetEntry> = {}): AssetEntry => ({
  file, title: "A plan", rights_statement: "No known restrictions on publication.", confirmed_by_user: false, ai_generated: false, asset_type: "Photo", ...more,
});
function saveAssets(entries: AssetEntry[]): void {
  mkdirSync(join(assets, "Housing/Images"), { recursive: true });
  for (const { file } of entries) if (!file.includes("gone") && !file.startsWith("..")) writeFileSync(join(assets, "Housing", file), `picture ${file}`);
  writeJson(join(assets, "Housing"), "rights.json", entries);
}
const go = (options = {}, link = LINK) => start(link, root, { data, assets, ...options });
/** Every file under a folder with its contents and the time it changed. */
const snapshot = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name)).sort().map((f) => `${f} ${statSync(f).mtimeMs} ${readFileSync(f, "utf8")}`);

beforeEach(() => {
  process.env.PIPELINE_ENABLED = "true";
  root = mkdtempSync(join(tmpdir(), "videos-"));
  assets = join(root, "Playlists Assets");
  mkdirSync(join(root, "backlog"));
  writeFileSync(join(root, "backlog/backlog.csv"), "id,series,title,status,notes\n1,Homes,Another house,idea,Pilot\n");
  data = dataFolder();
  saveAssets([entry(`Images/${SLUG}-plan.jpg`)]);
});
afterEach(() => { if (was === undefined) delete process.env.PIPELINE_ENABLED; else process.env.PIPELINE_ENABLED = was; });

test("a finished concept becomes an episode with an approved script", async () => {
  const c = concept((x) => { x.sections.factcheck!.flags = ["Numbers: 1920"]; });
  writeConcept(data, c);
  const before = snapshot(data);
  const result = await go();
  assert.equal(result.slug, SLUG);
  assert.deepEqual(result.flags.map((f) => f.text), ["Numbers: 1920"]);
  const episode = readEpisode(root, SLUG);
  assert.deepEqual(episode.history.map((h) => h.status), ["idea", "researched", "scripted", "script_approved"]);
  assert.deepEqual(episode.history.at(-1)!.approval, { by: "Robyn", link: LINK, date: "2027-01-04" });
  assert.deepEqual(readBacklog(root).map((r) => [r.id, r.series, r.title, r.status]), [["1", "Homes", "Another house", "idea"], ["2", "Homes", "A made-up house", "script_approved"]]);
  const here = join(root, "episodes", SLUG);
  assert.equal(readFileSync(join(here, "script.md"), "utf8"), script());
  const read = (name: string) => JSON.parse(readFileSync(join(here, name), "utf8"));
  assert.deepEqual(read("rights.json").map((e: AssetEntry) => e.file), [`assets/Images/${SLUG}-plan.jpg`]);
  assert.ok(existsSync(join(here, "assets/Images", `${SLUG}-plan.jpg`)));
  assert.equal(read("sources.json")[0].facts[0].quote, "built in 1920");
  assert.equal(read("claims.json").length, 7);
  assert.equal(readProduction(root, SLUG)!.script.said, "yes, go");
  assert.deepEqual(snapshot(data), before, "concept-data is only read");
});

test("running it twice changes nothing", async () => {
  writeConcept(data, concept());
  await go();
  const before = snapshot(root);
  assert.deepEqual((await go()).changed, []);
  assert.deepEqual(snapshot(root), before);
});

test("any page, file path or short name of the concept works, and other links stop", async () => {
  writeConcept(data, concept());
  for (const link of [`http://localhost:9000/housing/${SLUG}/keywords.html#top`, `/Users/x/Concept Collection/housing/${SLUG}/`, SLUG]) assert.equal((await go({}, link)).slug, SLUG);
  await assert.rejects(go({}, "http://localhost:8795/housing/no-such-house/"), /No concept matches/);
});

const refusals: [string, (c: Concept) => void, RegExp][] = [
  ["the pitch isn't approved", (c) => { c.approvals.pitch = null; }, /hasn't approved the pitch/],
  ["the concept isn't approved", (c) => { c.approvals.concept = null; }, /hasn't approved the concept/],
  ["the script isn't approved", (c) => { c.approvals.script = null; }, /hasn't approved the script/],
  ["it isn't finished", (c) => { c.finished = null; }, /isn't finished/],
  ["the fact-check failed", (c) => { c.sections.factcheck!.result = "fail"; }, /fact-check hasn't passed/],
  ["there's no fact-check", (c) => { c.sections.factcheck = null; }, /fact-check hasn't passed/],
  ["something needs an OK", (c) => { c.needsOk = ["Naming a neighbor"]; }, /still has to OK: Naming a neighbor/],
  ["a source is missing", (c) => { c.sections.sources = ["S1", "S9"]; }, /doesn't list: S9/],
  ["the script was approved before that counted as Gate 1", (c) => { c.approvals.script!.date = "2026-12-30"; }, /before that counted as Gate 1/],
];
for (const [name, change, why] of refusals) test(`it stops, and writes nothing, when ${name}`, async () => {
  writeConcept(data, concept(change));
  const before = snapshot(root);
  await assert.rejects(go(), why);
  assert.deepEqual(snapshot(root), before);
});

test("it stops when the pipeline is off", async () => {
  writeConcept(data, concept());
  delete process.env.PIPELINE_ENABLED;
  await assert.rejects(go(), /PIPELINE_ENABLED is off/);
  assert.ok(!existsSync(join(root, "episodes")));
});

test("check shows the linked concept and changes nothing, even with the pipeline off", async () => {
  writeConcept(data, concept((c) => { c.approvals.script!.date = "2026-12-30"; }));
  writeConcept(data, concept((c) => { c.slug = "another-house"; c.site = "housing/another-house"; c.title = "Another house"; }));
  delete process.env.PIPELINE_ENABLED;
  const before = snapshot(root);
  const look = (link: string) => check(link, root, { data, assets });
  const first = look(LINK);
  assert.deepEqual([first.title, first.needsClearing, first.started, first.scriptPage], ["A made-up house", true, false, LINK.replace("index", "script")]);
  assert.deepEqual([look("another-house").title, look("another-house").needsClearing], ["Another house", false]);
  assert.throws(() => look("no-such-house"), /No concept matches/);
  assert.deepEqual(snapshot(root), before);
});

test("an older script approval needs Robyn's words once", async () => {
  writeConcept(data, concept((c) => { c.approvals.script!.date = "2026-12-30"; }));
  await go({ said: "yes, clear it" });
  assert.equal(readProduction(root, SLUG)!.clearedForVideo!.said, "yes, clear it");
  assert.deepEqual((await go()).changed, []);
});

test("a changed script stops, and a new approval clears later stages and approvals", async () => {
  const dir = writeConcept(data, concept());
  await go();
  const done = readProduction(root, SLUG)!;
  writeProduction(root, SLUG, { ...done, stages: { narrate: { inputs: "x", at: "2027-01-05" } }, approvals: { storyboard: { said: "ok", date: "2027-01-05" }, video: null } });
  appendFileSync(join(dir, "script.md"), "One more line [S1].\n");
  await assert.rejects(go(), /changed after Robyn approved it/);
  assert.equal(readProduction(root, SLUG)!.approvals.storyboard!.said, "ok");

  writeJson(dir, "concept.json", concept((c) => c.history.push({ date: "2027-01-04", event: "Script approved: “yes again”" })));
  assert.deepEqual((await go()).changed, ["production.json", "script.md", "claims.json"]);
  const now = readProduction(root, SLUG)!;
  assert.deepEqual([now.stages, now.approvals, now.script.said], [{}, { storyboard: null, video: null }, "yes again"]);

  moveEpisode(root, SLUG, "produced");
  appendFileSync(join(dir, "script.md"), "Another [S1].\n");
  writeJson(dir, "concept.json", concept((c) => c.history.push(...["a", "b"].map((x) => ({ date: "2027-01-04", event: `Script approved: “${x}”` })))));
  await assert.rejects(go(), /already produced/);
});

test("an existing backlog row and an untouched episode folder are used, and someone else's isn't", async () => {
  writeFileSync(join(root, "backlog/backlog.csv"), "id,series,title,status,notes\n1,Homes,A made-up house,idea,Pilot\n");
  writeConcept(data, concept((c) => { c.title = "A better title"; }));
  mkdirSync(join(root, "episodes", SLUG), { recursive: true });
  const status = { id: "1", slug: SLUG, title: "A made-up house", series: "Homes", status: "researched", history: [] };
  writeJson(join(root, "episodes", SLUG), "status.json", status);
  await assert.rejects(go(), /already researched, and it wasn't made from this concept/);
  writeJson(join(root, "episodes", SLUG), "status.json", { ...status, status: "idea" });
  await go();
  assert.equal(readBacklog(root).length, 1);
  assert.equal(readEpisode(root, SLUG).status, "script_approved");
});

test("a renamed concept keeps one row and one folder", async () => {
  writeJson(data, "ideas.json", [idea(SLUG, { title: "A made-up house" })]);
  writeConcept(data, concept((c) => { c.idea = SLUG; c.title = "A better title"; }));
  assert.equal((await go()).slug, SLUG);
  assert.deepEqual((await go()).changed, []);
  assert.equal(readBacklog(root).length, 2);
});

test("assets are read fresh, matched by concept, file name or episode title, and the rest are listed", async () => {
  writeConcept(data, concept());
  const other = concept((c) => { c.slug = `${SLUG}-two`; c.site = `housing/${SLUG}-two`; c.title = "The second house"; });
  writeConcept(data, other);
  const ours = [entry("Images/one.jpg", { concept: SLUG }), entry(`Images/${SLUG}-two.jpg`), entry("Images/house-three.jpg", { episode: "A made-up house" })];
  const theirs = [entry("Images/four.jpg", { concept: other.slug }), entry(`Images/${SLUG}-two-five.jpg`), entry("Images/six.jpg", { episode: "The second house" })];
  saveAssets([...ours, ...theirs, entry("Images/seven.jpg", { episode: "Old name" })]);
  const first = await go();
  assert.deepEqual(first.assets.use.map((e) => e.file), ours.map((e) => e.file));
  assert.deepEqual(first.assets.unmatched, ["Images/seven.jpg"]);
  assert.equal((await go({ confirm: ["Images/seven.jpg"] })).assets.use.length, 4);
  assert.deepEqual((await go()).changed, [], "the confirmation is kept");
  await assert.rejects(go({ confirm: ["Images/four.jpg"] }), /was saved for/);
  await assert.rejects(go({ confirm: ["Images/nope.jpg"] }), /Not in/);

  saveAssets([...ours, entry("Images/new.jpg", { concept: SLUG }), entry("Images/seven.jpg", { episode: "Old name" })]);
  assert.deepEqual((await go()).changed, ["1 asset files", "rights.json"]);
});

test("rights that ban this use are always refused, and unclear ones need Robyn", async () => {
  const why = (rights_statement: string, more: Partial<AssetEntry> = {}) => refusal(entry("a.jpg", { rights_statement, ...more }));
  for (const words of ["CC BY-NC 4.0", "CC BY-ND 2.0", "https://creativecommons.org/licenses/by-nc-nd/3.0/", "Non-commercial use only", "Editorial use only", "All rights reserved"]) {
    assert.ok(why(words) && why(words, { confirmed_by_user: true }), words);
  }
  for (const words of ["", "Rights unknown", "Publication may be restricted.", "Not in the public domain"]) {
    assert.ok(why(words), words);
    assert.equal(why(words, { confirmed_by_user: true }), null, words);
  }
  for (const words of ["CC0", "Public domain", "No known restrictions on publication.", "CC BY 2.0"]) assert.equal(why(words), null, words);
  assert.match(why("Public domain", { ai_generated: true })!, /no prompt/);

  writeConcept(data, concept());
  saveAssets([entry("Images/nc.jpg", { concept: SLUG, rights_statement: "CC BY-NC 4.0", confirmed_by_user: true }), entry("Images/gone.jpg", { concept: SLUG }), entry("../../outside.jpg", { concept: SLUG })]);
  const { assets: sorted } = await go();
  assert.deepEqual(sorted.refused.map((r) => r.why), ["noncommercial only", "the file is missing", "its path is outside the playlist's folder"]);
  assert.ok(!existsSync(join(root, "episodes", SLUG, "assets")));
});

test("the longest matching name owns a file", () => {
  const known = ["a-house", "a-house-two"].map((slug) => ({ slug, idea: null, title: slug }));
  assert.equal(ownerOf(entry("Images/a-house-two-plan.jpg"), known), "a-house-two");
  assert.equal(ownerOf(entry("Images/plan.jpg"), known), null);
});

test("a flag that needs an OK is recorded in Robyn's words and kept", async () => {
  writeConcept(data, concept((c) => { c.sections.factcheck!.flags = ["Not confirmed dead, needs Robyn's OK: A. Builder", "Numbers: 1920"]; }));
  assert.deepEqual((await go()).flags.map((f) => f.needsOk), [true, false]);
  assert.throws(() => okFlag(root, SLUG, "A. Builder", " "), /own words/);
  assert.throws(() => okFlag(root, SLUG, "1920", "ok"), /No flag/);
  okFlag(root, SLUG, "A. Builder", "fine to name");
  const again = await go();
  assert.deepEqual([again.changed, again.flags[0]!.ok!.said], [[], "fine to name"]);
});

test("a script splits into sentences, and tags stay with the sentence they follow", () => {
  assert.deepEqual(readScript("## One\n\nIt snowed [S1]. “Really?” they said [S2] [S3]. No tag here.\n\n## Two\n\nDone. [S4]\n"), [
    { heading: "One", sentences: [{ text: "It snowed.", sources: ["S1"] }, { text: "“Really?” they said.", sources: ["S2", "S3"] }, { text: "No tag here.", sources: [] }] },
    { heading: "Two", sentences: [{ text: "Done.", sources: ["S4"] }] },
  ]);
});

test("the command runs without Node on the path, and says why it stopped", () => {
  writeConcept(data, concept());
  const run = (enabled: string) => execFileSync("/bin/sh", [join(ROOT, "skills/video-producer/scripts/run.sh"), "start", LINK, "--root", root, "--data", data, "--assets", assets],
    { encoding: "utf8", stdio: "pipe", cwd: "/", env: { HOME: process.env.HOME, PATH: "/usr/bin:/bin", PIPELINE_ENABLED: enabled } });
  assert.throws(() => run("false"), /PIPELINE_ENABLED is off/);
  assert.match(run("true"), /Episode: episodes\/a-made-up-house[\s\S]*Assets it can use: 1 \(Photo 1\)/);
  rmSync(root, { recursive: true });
});
