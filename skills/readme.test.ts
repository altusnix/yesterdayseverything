import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const HERE = import.meta.dirname;
const ROOT = join(HERE, "..");
const guide = readFileSync(join(HERE, "README.md"), "utf8");

test("the guide covers every skill, and Claude Code can find each one", () => {
  const skills = readdirSync(HERE).filter((name) => existsSync(join(HERE, name, "SKILL.md")));
  assert.ok(skills.length >= 4);
  for (const name of skills) {
    assert.match(guide, new RegExp(`^### ${name}$`, "m"), `${name} has no section in skills/README.md`);
    assert.ok(existsSync(join(ROOT, ".claude/skills", name, "SKILL.md")), `${name} isn't linked from .claude/skills`);
  }
});

test("the guide covers every agent, and skills/agents shows them all", () => {
  const agents = readdirSync(join(ROOT, ".claude/agents")).filter((f) => f.endsWith(".md"));
  assert.deepEqual(readdirSync(join(HERE, "agents")).filter((f) => f.endsWith(".md")), agents);
  for (const file of agents) assert.ok(guide.includes(`](agents/${file})`), `${file} isn't in skills/README.md`);
});

test("every link and command in the guide is real", () => {
  const headings = [...guide.matchAll(/^#+ (.+)$/gm)].map((m) => m[1]!.toLowerCase().replaceAll(" ", "-"));
  for (const [, link = ""] of guide.matchAll(/\]\(([^)]+)\)/g)) assert.ok(link.startsWith("#") ? headings.includes(link.slice(1)) : existsSync(join(HERE, link)), link);
  const { scripts } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { scripts: Record<string, string> };
  for (const [, name = ""] of guide.matchAll(/`npm run ([\w:]+)/g)) assert.ok(scripts[name], `npm run ${name}`);
});
