import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { add } from "./add.ts";
import { approve, markReady, moveConcept, okItem, reopen, setState, stampOf, writeSections } from "./concept.ts";
import { matches } from "./duplicates.ts";
import { assetTerms, dataFolder, finishedConcept, idea, playlist, script, source, writeConcept } from "./fixtures.ts";
import { handled, inbox } from "./inbox.ts";
import { addPlaylist, changePlaylist } from "./playlists.ts";
import { overview, results, suggest } from "./read.ts";
import { rank } from "./rotation.ts";
import type { Concept, Correction, Idea, Playlist, Source } from "./schema.ts";
import { startConcept } from "./start.ts";
import { stateOf } from "./state.ts";
import { parseCsv, readJson, today, writeJson } from "./store.ts";
import { validate } from "./validate.ts";

let data = "";
beforeEach(() => { data = dataFolder(); });
const ideas = () => readJson<Idea[]>(data, "ideas.json");
const playlists = () => readJson<Playlist[]>(data, "playlists.json");
const concept = (slug: string, folder = "active") => readJson<Concept>(join(data, "concepts", folder, slug), "concept.json");
const passes = () => assert.deepEqual(validate(data).errors, []);
const daysAgo = (days: number) => new Date(Date.UTC(2026, 5, 30) - days * 864e5).toISOString().slice(0, 10);

// Rotation
const list = (...rows: [id: string, days: number | null, weight?: number, status?: Playlist["status"]][]) =>
  rows.map(([id, days, weight = 1, status = "on"]): Playlist => ({ ...playlist(id, id), weight, status, lastChosen: days === null ? null : daysAgo(days) }));
const order = (rows: Playlist[], counts: Record<string, number> = {}) => rank(rows, counts, "2026-06-30").ranked.map((r) => r.id);

test("the longest wait ranks first, times its weight", () => {
  assert.deepEqual(order(list(["a", 1], ["b", 2], ["c", 10], ["d", 30], ["e", 20])), ["d", "e", "c"]);
  assert.deepEqual(order(list(["a", 1], ["b", 2], ["c", 10, 4], ["d", 30], ["e", 20])), ["c", "d", "e"]);
});
test("the last two chosen sit out, even when others were chosen the same day", () => {
  assert.deepEqual(rank(list(["a", 1, 99], ["b", 2, 99], ["c", 3]), {}, "2026-06-30").sittingOut, ["a", "b"]);
  assert.deepEqual(order(list(["a", 0], ["b", 0], ["c", 0], ["d", 5])), ["d"]);
});
test("a paused playlist never ranks, but still counts as one of the last two", () => {
  assert.deepEqual(order(list(["a", 1, 1, "paused"], ["b", 2], ["c", 3], ["d", 4])), ["d", "c"]);
});
test("a playlist never chosen ranks level with the longest wait, and ties go to the fewest concepts", () => {
  assert.deepEqual(order(list(["a", 1], ["b", 2], ["c", 9], ["d", null], ["e", null]), { c: 2, d: 3, e: 0 }), ["e", "c", "d"]);
  assert.deepEqual(order(list(["a", null], ["b", null, 2])), ["b", "a"]);
});

test("suggest gives the top three, their saved ideas and anniversaries 6 to 12 weeks out", () => {
  writeJson(data, "ideas.json", [idea("one"), idea("two", { title: "Another", status: "rejected" })]);
  writeJson(data, "calendar.json", [
    { id: "soon", playlist: "sports", date: "1920-08-20", event: "In range", source: "S1" }, { id: "late", playlist: "sports", date: "1920-12-20", event: "Out of range", source: "S1" }]);
  const s = suggest(data, "2026-06-30");
  assert.deepEqual(s.top.map((p) => p.id), ["housing", "sports"]);
  assert.deepEqual(s.savedIdeas.map((i) => i.id), ["one"]);
  assert.deepEqual(s.anniversaries.map((a) => [a.id, a.next]), [["soon", "2026-08-20"]]);
  assert.deepEqual(s.neverOfferAgain.map((i) => i.id), ["two"]);
  assert.equal(s.playlists.length, 2);
});
test("an anniversary early next year still counts from late this year", () => {
  writeJson(data, "calendar.json", [{ id: "a", playlist: "sports", date: "1920-02-20", event: "A day", source: "S1" }]);
  assert.equal(suggest(data, "2026-12-30").anniversaries[0]?.next, "2027-02-20");
});

// Duplicates
const known = [
  idea("bradley", { title: "The Carl D. Bradley: Lake Michigan's 1958 wreck", status: "used", note: "Coast Guard report" }),
  idea("soo", { title: "How the Soo Locks turned the lakes into a highway" }), idea("levittown", { title: "Levittown and the invention of the suburb" }),
  idea("storm", { title: "The Great Lakes storm of 1913" }), idea("tunnel", { title: "The Detroit-Windsor Tunnel: a road under a river" }), idea("hudsons", { title: "Hudson's: Detroit's giant department store" }),
];
test("a reworded repeat is caught", () => {
  for (const title of ["The night the Bradley went down", "Bradley's last trip across the lake", "Why Levittown changed suburbs"]) assert.ok(matches(title, known).length, title);
  assert.equal(matches("The night the Bradley went down", known)[0]!.id, "bradley");
});
test("other forms of the same word match", () => {
  const list = [idea("barn", { title: "The barn that moved", status: "used" })];
  for (const title of ["A barn on the move", "Moving a barn", "How barns move"]) assert.ok(matches(title, list).length, title);
});
test("different stories that only share common words pass", () => {
  for (const title of ["How the zipper got its teeth", "Detroit's salt mines", "How a lighthouse lens works", "Why the lakes freeze", "The bridge at Zilwaukee"]) assert.deepEqual(matches(title, known), [], title);
});
test("another name for a story is remembered", () => {
  assert.deepEqual(matches("The limestone freighter that snapped", known), []);
  writeJson(data, "ideas.json", known);
  add(data, "alias", { id: "bradley", title: "The limestone freighter that snapped" });
  assert.equal(matches("A limestone freighter snapped in half", ideas())[0]?.id, "bradley");
  passes();
});
test("a close idea is refused until someone says why it's different", () => {
  writeJson(data, "ideas.json", known);
  const close = { title: "The Bradley's builders", playlist: "housing" };
  assert.throws(() => add(data, "idea", close), /bradley \(used\)/);
  assert.equal(ideas().length, known.length);
  add(data, "idea", { ...close, different: [{ from: "bradley", why: "About the shipyard" }] });
  assert.equal(ideas().at(-1)!.status, "saved");
  passes();
});
test("two close ideas added together are caught too, and neither is saved", () => {
  assert.throws(() => add(data, "idea", [{ title: "The Zeppelin barn", playlist: "housing" }, { title: "A barn for a Zeppelin", playlist: "housing" }]), /the-zeppelin-barn/);
  assert.equal(ideas().length, 0);
});

// Playlists
test("a new playlist works everywhere, and keeps its id when it's renamed", () => {
  addPlaylist(data, "Food and Drink");
  assert.ok(existsSync(join(data, "topics/food-and-drink.md")));
  add(data, "idea", { title: "Why ketchup won", playlist: "food-and-drink" });
  assert.ok(suggest(data, today()).top.some((p) => p.id === "food-and-drink"));
  changePlaylist(data, "food-and-drink", { name: "Food" });
  assert.deepEqual(playlists().at(-1), { id: "food-and-drink", name: "Food", otherNames: ["Food and Drink"], status: "on", weight: 1, lastChosen: null });
  assert.throws(() => addPlaylist(data, "food and drink"), /already/);
  passes();
});
test("dropping a playlist keeps its concepts and takes it out of the rotation", () => {
  writeConcept(data, finishedConcept());
  changePlaylist(data, "housing", { status: "dropped" });
  assert.ok(concept("a-made-up-house"));
  assert.ok(!suggest(data, today()).top.some((p) => p.id === "housing"));
  passes();
});
test("a bad weight is refused and nothing changes", () => {
  assert.throws(() => changePlaylist(data, "housing", { weight: 0 }), /weight/);
  assert.equal(playlists()[0]!.weight, 1);
});

// Concepts and approvals
function started(): void {
  add(data, "idea", { title: "A made-up house", playlist: "housing" });
  startConcept(data, "a-made-up-house");
}
const { sections, title } = finishedConcept();
const pitch = { sections: { uniqueness: sections.uniqueness } };
const shape = { sections: { summary: sections.summary, plan: { started: "Lansing, 1920", questions: ["Who built it?"], chapters: ["One", "Two", "Three"], risks: [], by: "ai" as const } } };
const { uniqueness: _u, summary: _s, direction: _d, plan: _p, factcheck, ...rest } = sections;
const SLUG = "a-made-up-house";

test("choosing a topic marks its playlist as chosen today", () => {
  started();
  assert.equal(playlists()[0]!.lastChosen, today());
  assert.equal(ideas()[0]!.status, "chosen");
  passes();
});
test("a concept goes from pitch to finished only with three approvals, in order", () => {
  started();
  assert.throws(() => approve(data, SLUG, "pitch", "yes"), /uniqueness/);
  writeSections(data, SLUG, pitch);
  assert.throws(() => approve(data, SLUG, "concept", "yes"), /pitch/);
  assert.throws(() => approve(data, SLUG, "pitch", " "), /Robyn's own words/);
  approve(data, SLUG, "pitch", "yes, number two");
  writeSections(data, SLUG, shape);
  approve(data, SLUG, "concept", "love it");
  writeSections(data, SLUG, { sections: rest, script: script(), assets: assetTerms() });
  assert.throws(() => approve(data, SLUG, "script", "yes"), /factcheck/);
  assert.equal(concept(SLUG).approvals.script, null);
  writeSections(data, SLUG, { sections: { factcheck: { ...factcheck!, result: "fail" } } });
  assert.throws(() => markReady(data, SLUG), /hasn't passed its fact-check/);
  writeSections(data, SLUG, { sections: { factcheck } });
  assert.equal(approve(data, SLUG, "script", "approved").finished, today());
  assert.deepEqual(concept(SLUG).approvals.pitch, { by: "Robyn", date: today() });
  assert.match(concept(SLUG).history.map((h) => h.event).join("\n"), /Pitch approved: “yes, number two”/);
  passes();
});
test("a step has to be written before it needs approval, and approving it starts the next one at created", () => {
  started();
  assert.deepEqual(stateOf(concept(SLUG)), { step: "pitch", state: "created" });
  assert.throws(() => markReady(data, SLUG), /uniqueness/);
  writeSections(data, SLUG, pitch);
  markReady(data, SLUG);
  assert.equal(stateOf(concept(SLUG)).state, "needs-approval");
  assert.throws(() => markReady(data, SLUG), /already/);
  markReady(data, SLUG, false);
  assert.equal(stateOf(concept(SLUG)).state, "created");
  markReady(data, SLUG);
  approve(data, SLUG, "pitch", "yes");
  assert.deepEqual(stateOf(concept(SLUG)), { step: "concept", state: "created" });
  passes();
});
test("a click on the site approves only the step it shows, and only if nothing changed since", () => {
  started();
  writeSections(data, SLUG, pitch);
  const dir = join(data, "concepts/active", SLUG);
  const click = (step: "pitch" | "concept" | "script", state: "created" | "needs-approval" | "accepted", note = "", seen = stampOf(dir)) => setState(data, { concept: SLUG, step, state, seen, note });
  const old = stampOf(dir);
  writeSections(data, SLUG, { title: "A new title" });
  assert.throws(() => click("pitch", "accepted", "", old), /changed after you opened/);
  assert.throws(() => click("script", "accepted"), /isn't on the script step/);
  assert.deepEqual(click("pitch", "accepted", "love it"), { step: "concept", state: "created" });
  assert.equal(concept(SLUG).history.at(-1)!.event, "Pitch approved: “Accepted on the site: love it”");
  assert.throws(() => click("concept", "accepted"), /summary/);
  assert.throws(() => click("pitch", "created"), /Say why/);
  assert.deepEqual(click("pitch", "needs-approval", "New angle"), { step: "pitch", state: "needs-approval" });
  moveConcept(data, SLUG, "saved");
  assert.throws(() => setState(data, { concept: SLUG, step: "pitch", state: "accepted", seen: "" }), /put away/);
  passes();
});
test("approved work can't change until it's reopened, which clears the later approvals too", () => {
  writeConcept(data, finishedConcept());
  assert.throws(() => writeSections(data, SLUG, { script: script() }), /reopen/i);
  assert.throws(() => writeSections(data, SLUG, pitch), /reopen/i);
  reopen(data, SLUG, "concept", "New angle");
  const { approvals, finished } = concept(SLUG);
  assert.ok(approvals.pitch && !approvals.concept && !approvals.script && !finished);
  passes();
});
test("changing the script or facts clears the old fact-check", () => {
  writeConcept(data, finishedConcept());
  reopen(data, SLUG, "script", "Fix a line");
  writeSections(data, SLUG, { script: script().replace("word", "words") });
  assert.equal(concept(SLUG).sections.factcheck, null);
});
test("approvals can't be written in by hand, and bad sections aren't saved", () => {
  started();
  assert.throws(() => writeSections(data, SLUG, { approvals: finishedConcept().approvals } as object), /approvals/);
  assert.throws(() => writeSections(data, SLUG, { sections: { facts: [{ ...sections.facts![0]!, citations: [] }] } }), /F1 has no source/);
  assert.equal(concept(SLUG).sections.facts, null);
  writeSections(data, SLUG, { title: `${title} again` });
  assert.equal(concept(SLUG).title, "A made-up house again");
});
test("moving a concept keeps its history, its site path and its idea in step", () => {
  started();
  const { site } = concept(SLUG);
  moveConcept(data, SLUG, "saved", { note: "Later" });
  assert.equal(concept(SLUG, "saved").site, site);
  assert.equal(ideas()[0]!.status, "saved");
  assert.deepEqual(overview(data).waiting, []);
  moveConcept(data, SLUG, "active");
  assert.equal(ideas()[0]!.status, "chosen");
  assert.deepEqual(concept(SLUG).history.map((h) => h.event), ["Started from an idea", "Moved from active to saved: Later", "Moved from saved to active"]);
  assert.throws(() => moveConcept(data, SLUG, "used"), /isn't finished/);
  passes();
});
test("dropping a concept keeps it, with the reason, and it's never offered again", () => {
  started();
  assert.throws(() => moveConcept(data, SLUG, "saved", { drop: true }), /reason/);
  moveConcept(data, SLUG, "saved", { drop: true, note: "boring" });
  assert.deepEqual([ideas()[0]!.status, ideas()[0]!.reason], ["rejected", "boring"]);
  assert.deepEqual(overview(data).reasons, { boring: 1 });
});

// Records
test("a source is added once, and opening it again updates it", () => {
  const { id: _, usedBy: __, ...fresh } = { ...source("S9"), url: "https://example.com/new" };
  assert.deepEqual(add(data, "source", fresh), ["S4"]);
  assert.deepEqual(add(data, "source", { url: "https://example.com/new/", problems: ["Paywall"], usedBy: ["topics/housing"] }), ["S4"]);
  const saved = readJson<Source[]>(data, "sources.json").at(-1)!;
  assert.deepEqual([saved.problems, saved.usedBy, saved.title], [["Paywall"], ["topics/housing"], fresh.title]);
  passes();
});
test("a correction lowers its source's score, but never below 1", () => {
  writeConcept(data, finishedConcept());
  for (let i = 0; i < 5; i++) add(data, "correction", { concept: SLUG, wrong: "1921", fix: "1920", source: "S1" });
  const [first] = readJson<Source[]>(data, "sources.json");
  assert.equal(first!.score, 1);
  assert.match(first!.scoreReason, /correction/i);
  assert.equal(readJson<Correction[]>(data, "corrections.json").length, 5);
  passes();
});
test("searches, anniversaries and runs are logged, with gaps filled in", () => {
  add(data, "keyword", { term: 'kit "house", 1920', playlist: "housing", purpose: "topic research", found: "Two reports", reuse: "yes" });
  add(data, "anniversary", { playlist: "housing", date: "1920-01-02", event: "A day", source: "S1" });
  add(data, "run", { offered: ["one"], chosen: null, approvals: [], searches: 2, opened: 3, session: "none" });
  assert.equal(parseCsv(readFileSync(join(data, "keywords.csv"), "utf8"))[1]![0], 'kit "house", 1920');
  assert.match(readFileSync(join(data, "logs/runs.jsonl"), "utf8"), /"costEstimateUsd":"not available"/);
  assert.throws(() => add(data, "anniversary", { playlist: "housing", date: "1920-01-03", event: "Another day", source: "S9" }), /S9/);
  assert.throws(() => add(data, "keyword", { trem: "typo" }), /trem/);
  passes();
});
test("a video keeps one row, and no conclusions are drawn under five", () => {
  writeConcept(data, finishedConcept());
  const row = { concept: SLUG, link: "https://youtu.be/1", published: "2026-01-06", title: "A", views: 10, ctr_percent: 4, retention_percent: 40, watch_hours: 2 };
  add(data, "youtube", row);
  add(data, "youtube", { concept: SLUG, link: "https://youtu.be/1", views: 20 });
  const [, ...rows] = parseCsv(readFileSync(join(data, "logs/youtube.csv"), "utf8"));
  assert.deepEqual([rows.length, rows[0]![6], rows[0]![3]], [1, "20", "A"]);
  assert.deepEqual(results(data), { videos: 1, enough: false });
  for (const n of [2, 3, 4, 5]) add(data, "youtube", { ...row, link: `https://youtu.be/${n}` });
  const r = results(data);
  assert.ok(r.enough);
  assert.deepEqual([r.byPlaylist[0]!.name, r.byPlaylist[0]!.videos, r.byPlaylist[0]!.averageViews], ["housing", 5, 12]);
  passes();
});
test("the inbox marks what was handled and never changes the text", () => {
  const file = join(data, "inbox.md");
  const text = `${readFileSync(file, "utf8")}\nLook at this\nhttps://example.com\n\nKetchup history`;
  writeFileSync(file, text);
  assert.deepEqual(inbox(data).map((n) => n.text), ["Look at this\nhttps://example.com", "Ketchup history"]);
  handled(data, inbox(data)[0]!.line, "saved as an idea");
  assert.deepEqual(inbox(data).map((n) => n.text), ["Ketchup history"]);
  handled(data, inbox(data)[0]!.line, "saved too");
  const after = readFileSync(file, "utf8");
  assert.equal(after.split("\n").filter((l) => !l.startsWith("> Handled")).join("\n").trimEnd(), text);
  assert.throws(() => handled(data, 999, "x"), /No note/);
});
test("only Robyn's words clear something that needs an OK, and the script waits for it", () => {
  writeConcept(data, finishedConcept());
  reopen(data, SLUG, "script", "Added a name");
  writeSections(data, SLUG, { needsOk: ["Names a living person"] });
  assert.throws(() => writeSections(data, SLUG, { needsOk: [] }), /Only Robyn/);
  assert.throws(() => approve(data, SLUG, "script", "yes"), /living person/);
  assert.throws(() => okItem(data, SLUG, "Names a living person", ""), /own words/);
  okItem(data, SLUG, "Names a living person", "that's fine");
  assert.ok(approve(data, SLUG, "script", "yes").finished);
});
test("the overview shows what's waiting on Robyn", () => {
  started();
  mkdirSync(join(data, "concepts/active"), { recursive: true });
  assert.deepEqual(overview(data).waiting.map((w) => [w.slug, w.step]), [[SLUG, "pitch"]]);
});
