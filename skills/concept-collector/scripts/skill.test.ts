import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { add } from "./add.ts";
import type { Kind } from "./add.ts";
import { writeSections } from "./concept.ts";
import { dataFolder } from "./fixtures.ts";
import { FIELDS, SECTIONS, WORKING } from "./schema.ts";
import { startConcept } from "./start.ts";
import { REPO, readJson } from "./store.ts";
import { validate } from "./validate.ts";

const SKILL = join(REPO, "skills/concept-collector");
const LINK = join(REPO, ".claude/skills/concept-collector");
const read = (file: string) => readFileSync(join(SKILL, file), "utf8");
const references = () => readdirSync(join(SKILL, "references")).map((f) => `references/${f}`);

test("SKILL.md is short, named after its folder, and says when to use it", () => {
  const text = read("SKILL.md");
  const [, head = ""] = text.split(/^---$/m);
  const description = /^description: (.*)$/m.exec(head)?.[1] ?? "";
  assert.match(head, /^name: concept-collector$/m);
  assert.ok(description.length > 100 && description.length <= 1024, `description is ${description.length} characters`);
  assert.ok(text.split("\n").length < 500);
  // Claude Code keeps only about 5,000 tokens of a skill after a long chat is summarized.
  assert.ok(text.length < 18_000, `${text.length} characters`);
});
test("SKILL.md points to every reference file, and they all exist", () => {
  const named = [...new Set(read("SKILL.md").match(/references\/[a-z-]+\.md/g))].sort();
  assert.deepEqual(named, references().sort());
});
test("every command the skill's files mention is a real one", () => {
  const help = spawnSync(process.execPath, [join(SKILL, "scripts/concepts.ts")], { encoding: "utf8" }).stderr;
  const real = new Set([...help.matchAll(/^ {2}([a-z]+)\b/gm)].map((m) => m[1]!));
  const used = ["SKILL.md", ...references()].flatMap((f) => [...read(f).matchAll(/`concepts ([a-z]+)/g)].map((m) => m[1]!));
  assert.ok(used.length > 15);
  assert.deepEqual(used.filter((c) => !real.has(c)), []);
});
test("the field guide names every section, and its examples save and pass", () => {
  const text = read("references/fields.md");
  for (const name of [...SECTIONS, ...WORKING]) assert.ok(text.includes(`\`${name}\``), name);
  const data = dataFolder();
  const blocks = [...text.matchAll(/^```json (\S+)\n([\s\S]*?)^```$/gm)];
  const of = (kind: string) => blocks.filter((b) => b[1] === kind).map((b) => JSON.parse(b[2]!));
  for (const kind of ["source", "idea", "keyword", "anniversary"] as Kind[]) {
    assert.ok(of(kind).length, `no ${kind} example`);
    for (const row of of(kind)) add(data, kind, row);
  }
  const [{ id }] = readJson<{ id: string }[]>(data, "ideas.json") as [{ id: string }];
  startConcept(data, id);
  for (const input of of("write")) writeSections(data, id, input);
  writeSections(data, id, { assets: of("assets")[0] });
  assert.deepEqual(validate(data).errors, []);
  for (const field of FIELDS["asset-search.json"]) assert.ok(text.includes(`"${field}"`), field);
});
test("Claude Code can find the skill, and it runs through the link without Node on the path", () => {
  assert.ok(existsSync(join(LINK, "SKILL.md")));
  const data = dataFolder();
  mkdirSync(join(data, "concepts/active"), { recursive: true });
  const out = execFileSync("/bin/sh", [join(LINK, "scripts/run.sh"), "validate", "--data", data], { encoding: "utf8", env: { HOME: process.env.HOME, PATH: "/usr/bin:/bin" }, cwd: "/" });
  assert.match(out, /Everything passes/);
});
