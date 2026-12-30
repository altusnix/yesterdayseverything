import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { dataFolder, tempDir } from "./fixtures.ts";
import { importIdeas } from "./import.ts";
import type { Concept, Idea } from "./schema.ts";
import { startConcept } from "./start.ts";
import { readJson } from "./store.ts";
import { validate } from "./validate.ts";

const FILES = {
  "backlog/backlog.csv": 'id,series,title,status,notes\n1,Homes,"A house, by ""mail""",idea,Pilot. Start from: Catalogs\n',
  "topic-backlog.md": [
    "# Topic backlog", "", "Some notes.", "", "## Sports", "",
    "- A one-line game: Started in a gym. https://example.com/gym (secondary) (added 2026-01-05)", "",
    "### A longer game: the story", "", "- **Story:** It began outside.", "- **Source:** [A museum](https://example.com/museum) (secondary)", "- **Added:** 2026-01-06", "",
    "## Gardens", "", "- A lost garden: Nobody knows.", "",
  ].join("\n"),
  "topic-archive.md": "",
};
function repo(): string {
  const root = tempDir();
  mkdirSync(join(root, "backlog"));
  for (const [file, text] of Object.entries(FILES)) writeFileSync(join(root, file), text);
  return root;
}
const ideas = (data: string) => readJson<Idea[]>(data, "ideas.json");

test("ideas come in from both files, with old playlist names matched", () => {
  const data = dataFolder();
  const result = importIdeas(data, repo());
  assert.deepEqual(ideas(data).map((i) => [i.id, i.playlist, i.status, i.date]), [
    ["a-house-by-mail", "housing", "saved", ideas(data)[0]!.date],
    ["a-one-line-game", "sports", "saved", "2026-01-05"],
    ["a-longer-game-the-story", "sports", "saved", "2026-01-06"],
  ]);
  assert.equal(ideas(data)[0]!.title, 'A house, by "mail"');
  assert.equal(ideas(data)[0]!.note, "Pilot. Start from: Catalogs");
  assert.deepEqual(ideas(data)[1]!.links, ["https://example.com/gym"]);
  assert.deepEqual(ideas(data)[2]!.links, ["https://example.com/museum"]);
  assert.match(ideas(data)[2]!.note, /It began outside/);
  assert.deepEqual(result.skipped, ["A lost garden: no playlist called Gardens"]);
  assert.deepEqual(validate(data).errors, []);
});

test("importing twice adds nothing, keeps edits and leaves the files alone", () => {
  const data = dataFolder();
  const root = repo();
  importIdeas(data, root);
  const edited = ideas(data).map((i) => ({ ...i, playlist: "sports" }));
  writeFileSync(join(data, "ideas.json"), JSON.stringify(edited));
  assert.equal(importIdeas(data, root).added.length, 0);
  assert.deepEqual(ideas(data), edited);
  for (const [file, text] of Object.entries(FILES)) assert.equal(readFileSync(join(root, file), "utf8"), text);
});

test("a topic that moves to the archive becomes used", () => {
  const data = dataFolder();
  const root = repo();
  importIdeas(data, root);
  writeFileSync(join(root, "topic-archive.md"), "## Sports\n\n- A one-line game: Started in a gym. (used 2026-02-01)\n");
  assert.deepEqual(importIdeas(data, root).used, ["a-one-line-game"]);
  assert.equal(ideas(data).find((i) => i.id === "a-one-line-game")!.status, "used");
});

test("starting a concept makes a folder that waits on the pitch, and never overwrites one", () => {
  const data = dataFolder();
  importIdeas(data, repo());
  const dir = startConcept(data, "a-house-by-mail");
  const concept = readJson<Concept>(dir, "concept.json");
  assert.equal(concept.site, "housing/a-house-by-mail");
  assert.deepEqual(concept.approvals, { pitch: null, concept: null, script: null });
  assert.ok(Object.values(concept.sections).every((s) => s === null));
  assert.ok(existsSync(join(data, "concepts/active/a-house-by-mail")));
  assert.equal(ideas(data)[0]!.status, "chosen");
  assert.deepEqual(validate(data).errors, []);
  assert.throws(() => startConcept(data, "a-house-by-mail"), /already/);
  assert.throws(() => startConcept(data, "nope"), /No idea/);
});
