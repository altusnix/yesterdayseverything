import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT } from "../../../agents/shared/env.ts";
import { TYPES } from "../../../agents/timeline/storyboard.ts";
import type { AssetTerm, Concept } from "../../concept-collector/scripts/schema.ts";

const SKILL = join(ROOT, "skills/video-producer");
const read = (file: string) => readFileSync(join(SKILL, file), "utf8");

test("SKILL.md is short, named after its folder, and linked where Claude Code looks", () => {
  const text = read("SKILL.md");
  const description = /^description: (.*)$/m.exec(text)?.[1] ?? "";
  assert.match(text, /^name: video-producer$/m);
  assert.ok(description.startsWith("Use when") && description.length <= 1024);
  assert.ok(text.length < 18_000);
  assert.ok(existsSync(join(ROOT, ".claude/skills/video-producer/SKILL.md")));
});
test("it names its reference files, and only real commands", () => {
  assert.deepEqual([...new Set(read("SKILL.md").match(/references\/[a-z-]+\.md/g))].sort(), readdirSync(join(SKILL, "references")).map((f) => `references/${f}`).sort());
  const help = spawnSync("/bin/sh", [join(SKILL, "scripts/run.sh")], { encoding: "utf8" }).stderr;
  const real = new Set([...help.matchAll(/^ {2}([a-z]+) /gm)].map((m) => m[1]!));
  const used = ["SKILL.md", "references/storyboard.md"].flatMap((f) => [...read(f).matchAll(/`videos ([a-z]+)/g)].map((m) => m[1]!));
  assert.ok(used.length > 8);
  assert.deepEqual(used.filter((c) => !real.has(c)), []);
});
test("the storyboard guide covers every shot type", () => {
  for (const type of TYPES) assert.ok(read("references/storyboard.md").includes(`\`${type}\``), type);
});
test("no real concept, its people or its pictures are named in the skill, its code or its tests", () => {
  const base = join(ROOT, "concept-data/concepts");
  const wanted = new Set<string>();
  for (const dir of ["active", "saved", "used"].flatMap((f) => (existsSync(join(base, f)) ? readdirSync(join(base, f)).filter((s) => !s.startsWith(".")).map((s) => join(base, f, s)) : []))) {
    if (!existsSync(join(dir, "concept.json"))) continue;
    const { slug, title, sections } = JSON.parse(readFileSync(join(dir, "concept.json"), "utf8")) as Concept;
    const list = join(dir, "asset-search.json");
    const terms = existsSync(list) ? (JSON.parse(readFileSync(list, "utf8")) as AssetTerm[]).flatMap((t) => [t.term, t.backup, ...t.oldNames]) : [];
    // Names may have a note after them, such as "Someone (the inventor)". One-word terms can be everyday words.
    const names = [...(sections.notes?.people ?? []), ...terms].map((n) => n.split(/[(,:;]/)[0]!.trim()).filter((n) => n.includes(" "));
    for (const n of [slug, title, ...names, ...(sections.notes?.oldNames ?? []).filter((x) => x.length > 5)]) wanted.add(n.toLowerCase());
  }
  const files = ["skills/video-producer", ...["intake", "timeline", "metadata", "voice", "render", "thumbs"].map((d) => `agents/${d}`), "render/src"]
    .flatMap((d) => readdirSync(join(ROOT, d), { recursive: true, encoding: "utf8" }).map((f) => `${d}/${f}`)).filter((f) => /\.(md|ts|tsx|py)$/.test(f));
  for (const file of files) {
    const text = readFileSync(join(ROOT, file), "utf8").toLowerCase();
    for (const name of wanted) assert.ok(!text.includes(name), `${file} mentions “${name}”`);
  }
});
