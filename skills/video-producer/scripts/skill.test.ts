import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT } from "../../../agents/shared/env.ts";
import { TYPES } from "../../../agents/timeline/storyboard.ts";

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
test("no real concept is named in the skill or its code", () => {
  const slugs = ["active", "saved", "used"].flatMap((f) => (existsSync(join(ROOT, "concept-data/concepts", f)) ? readdirSync(join(ROOT, "concept-data/concepts", f)) : [])).filter((s) => !s.startsWith("."));
  const files = ["skills/video-producer/SKILL.md", "skills/video-producer/scripts/videos.ts", ...["intake", "timeline", "metadata", "voice", "render"].flatMap((d) => readdirSync(join(ROOT, "agents", d)).map((f) => `agents/${d}/${f}`))];
  for (const file of files) for (const slug of slugs) assert.ok(!readFileSync(join(ROOT, file), "utf8").includes(slug), `${file} names ${slug}`);
});
