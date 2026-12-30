import assert from "node:assert/strict";
import { appendFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { assetTerms, dataFolder, finishedConcept, idea, script, source, writeConcept } from "./fixtures.ts";
import { FIELDS } from "./schema.ts";
import type { Concept } from "./schema.ts";
import { DEFAULT_DATA, writeJson } from "./store.ts";
import { validate } from "./validate.ts";

const failsWith = (data: string, pattern: RegExp) => {
  const { errors } = validate(data);
  assert.ok(errors.some((e) => pattern.test(e)), `expected ${pattern}, got:\n${errors.join("\n") || "no errors"}`);
};
/** Changes a finished concept, then expects validation to fail. */
const conceptFails = (change: (c: Concept) => void, pattern: RegExp) => {
  const data = dataFolder();
  const concept = finishedConcept();
  change(concept);
  writeConcept(data, concept);
  failsWith(data, pattern);
};

test("a new data folder and a finished concept both pass", () => {
  const data = dataFolder();
  assert.deepEqual(validate(data).errors, []);
  writeConcept(data, finishedConcept());
  assert.deepEqual(validate(data).errors, []);
});

test("a missing or unknown field fails", () => {
  const data = dataFolder();
  const { weight, ...rest } = { ...JSON.parse(readFileSync(join(data, "playlists.json"), "utf8"))[0], colour: "red" };
  writeJson(data, "playlists.json", [rest]);
  failsWith(data, /playlists\.json.*missing.*weight/);
  failsWith(data, /playlists\.json.*unknown.*colour/);
});

test("one broken entry is reported once, not everywhere it's used", () => {
  const data = dataFolder();
  writeConcept(data, finishedConcept());
  for (const [file, field] of [["playlists.json", "weight"], ["sources.json", "goodFor"]] as const) {
    const rows = JSON.parse(readFileSync(join(data, file), "utf8")) as Record<string, unknown>[];
    delete rows[0]![field];
    writeJson(data, file, rows);
  }
  assert.deepEqual(validate(data).errors, ["playlists.json housing is missing weight", "sources.json S1 is missing goodFor"]);
});

test("a bad date fails, even one that looks right", () => {
  const data = dataFolder();
  writeJson(data, "ideas.json", [idea("one", { date: "2026-02-30" })]);
  failsWith(data, /ideas\.json one.*date/);
});

test("an idea needs a real playlist, a real status and its own id", () => {
  const data = dataFolder();
  writeJson(data, "ideas.json", [idea("one", { playlist: "nope" }), idea("one", { status: "maybe" as "saved" })]);
  failsWith(data, /no playlist called nope/);
  failsWith(data, /status/);
  failsWith(data, /used twice/);
});

test("a missing file fails", () => {
  const data = dataFolder();
  rmSync(join(data, "calendar.json"));
  failsWith(data, /calendar\.json is missing/);
});

test("calendar dates and corrections need a source that exists", () => {
  const data = dataFolder();
  writeJson(data, "calendar.json", [{ id: "one", playlist: "housing", date: "1920-01-01", event: "A day", source: "S9" }]);
  writeJson(data, "corrections.json", [{ id: "C1", concept: "nope", date: "2026-01-01", wrong: "a", fix: "b", source: "S8" }]);
  failsWith(data, /calendar\.json.*S9/);
  failsWith(data, /corrections\.json.*S8/);
  failsWith(data, /no concept called nope/);
});

test("a topic page needs all seven parts, and each claim needs a source or the word Lead", () => {
  const data = dataFolder();
  const file = join(data, "topics/housing.md");
  const page = readFileSync(file, "utf8");
  writeFileSync(file, page.replace("## Our angle", "## Angle"));
  failsWith(data, /topics\/housing\.md.*Our angle/);
  const withBullet = (text: string) => writeFileSync(file, page.replace(/(## Misconceptions to check\n)/, `$1\n- ${text}\n`));
  withBullet("Houses were always blue.");
  failsWith(data, /Houses were always blue/);
  withBullet("Houses were blue. [S9](https://example.com/S9)");
  failsWith(data, /S9/);
  withBullet("Houses were blue. [S1](https://example.com/other)");
  failsWith(data, /S1.*link/);
  withBullet("Lead: Houses may have been blue.");
  assert.deepEqual(validate(data).errors, []);
  withBullet("Placeholder: not researched yet.");
  assert.deepEqual(validate(data).errors, []);
  withBullet("Houses were blue. [S1](https://example.com/S1)");
  assert.deepEqual(validate(data).errors, []);
});

test("keyword and YouTube files keep their columns, and values are checked", () => {
  const data = dataFolder();
  appendFileSync(join(data, "keywords.csv"), "a term,,YouTube,,housing,2026-01-02,guessing,Nothing,maybe\n");
  failsWith(data, /keywords\.csv line 2.*purpose/);
  failsWith(data, /keywords\.csv line 2.*reuse/);
  writeFileSync(join(data, "logs/youtube.csv"), "concept,link\n");
  failsWith(data, /youtube\.csv.*columns/);
});

test("a run without readable usage says not available, and nothing else", () => {
  const data = dataFolder();
  const run = { date: "2026-01-02", session: "abc", offered: [], chosen: null, approvals: [], searches: 1, opened: 1, tokens: "not available", costEstimateUsd: "not available" };
  const save = (r: object) => writeFileSync(join(data, "logs/runs.jsonl"), JSON.stringify(r) + "\n");
  save(run);
  assert.deepEqual(validate(data).errors, []);
  save({ ...run, costEstimateUsd: "about $2" });
  failsWith(data, /runs\.jsonl line 1.*costEstimateUsd/);
});

test("a fact with no source fails", () => conceptFails((c) => { c.sections.facts![0]!.citations = []; }, /F1.*source/));
test("a fact with no quote fails", () => conceptFails((c) => { c.sections.facts![0]!.citations[0]!.quote = ""; }, /F1.*quote/));
test("a disputed point needs two sides", () => conceptFails((c) => { c.sections.facts![1]!.citations.pop(); }, /F2.*side/));
test("an opinion needs a name", () => conceptFails((c) => { c.sections.facts![2]!.holder = null; }, /F3.*who holds it/));
test("a cited source must be listed in the concept", () => conceptFails((c) => { c.sections.sources = ["S1", "S2"]; }, /S3/));
test("a finished concept with a missing section fails", () => conceptFails((c) => { c.sections.timeline = null; }, /timeline/));
test("a concept can't be finished without all three approvals", () => {
  for (const step of ["pitch", "concept", "script"] as const) conceptFails((c) => { c.approvals[step] = null; }, new RegExp(`${step} approval`));
});
test("only Robyn can approve", () => conceptFails((c) => { c.approvals.pitch!.by = "Claude"; }, /Robyn/));
test("a long title fails", () => conceptFails((c) => { c.sections.titles!.options[0] = "x".repeat(70); }, /under 70/));
test("a popular score needs evidence", () => conceptFails((c) => { c.sections.uniqueness!.scores.popular.score = 4; }, /popular.*evidence/));
test("a failed fact-check can't be finished", () => conceptFails((c) => { c.sections.factcheck!.result = "fail"; }, /fact-check/));

test("placeholder text can't be finished", () => conceptFails((c) => { c.sections.summary!.story = "Placeholder: write this."; }, /placeholder/));

test("a cited source must have been opened", () => {
  const data = dataFolder();
  writeJson(data, "sources.json", [{ ...source("S1"), lastOpened: null }, source("S2"), source("S3")]);
  writeConcept(data, finishedConcept());
  failsWith(data, /S1.*opened/);
});

test("the script's tags, shape and length are checked", () => {
  const data = dataFolder();
  const dir = writeConcept(data, finishedConcept());
  const save = (text: string) => writeFileSync(join(dir, "script.md"), text);
  save(script().replace("[S1]", "[S7]"));
  failsWith(data, /script\.md.*S7/);
  save(script().replace("## Short 2", "## Extra"));
  failsWith(data, /script\.md.*Short 2/);
  save(script().replace(/(word ){400}/, ""));
  failsWith(data, /script\.md.*3,000 to 4,000/);
});

test("asset search terms are one to three words and point to a fact", () => {
  const data = dataFolder();
  const dir = writeConcept(data, finishedConcept());
  writeJson(dir, "asset-search.json", [{ ...assetTerms()[0]!, term: "a very long term", fact: "F9" }]);
  failsWith(data, /one to three words/);
  failsWith(data, /F9/);
});

test("a first, only or invented claim without a primary source gets a warning", () => {
  const data = dataFolder();
  writeJson(data, "sources.json", [source("S1", "secondary"), source("S2"), source("S3")]);
  const concept = finishedConcept();
  concept.sections.facts![0]!.text = "It was the first kit house.";
  writeConcept(data, concept);
  assert.ok(validate(data).warnings.some((w) => /F1.*primary/.test(w)));
});

test("a concept can't sit in two folders", () => {
  const data = dataFolder();
  writeConcept(data, finishedConcept());
  writeConcept(data, finishedConcept(), "saved");
  failsWith(data, /two folders/);
});

test("the README lists every field, and the real data passes", () => {
  const readme = readFileSync(join(DEFAULT_DATA, "README.md"), "utf8");
  for (const [file, fields] of Object.entries(FIELDS)) for (const field of fields) {
    assert.ok(readme.includes(`\`${field}\``), `README.md is missing ${field} from ${file}`);
  }
  assert.deepEqual(validate(DEFAULT_DATA).errors, []);
});
