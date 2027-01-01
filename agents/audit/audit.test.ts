import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { writeJson } from "../../skills/concept-collector/scripts/store.ts";
import { SLUG, data, here, root, setUp } from "../render/fixtures.ts";
import { readProduction, sha256, writeProduction } from "../shared/production.ts";
import { audit, auditRepo, episodes } from "./audit.ts";

const AT = "2026-01-05T00:00:00Z";
const broken = () => audit(root, SLUG, { data }).findings.filter((f) => f.broken).map((f) => f.text);
const edit = (file: string, change: (value: any) => void) => { const value = JSON.parse(readFileSync(join(here, file), "utf8")); change(value); writeJson(here, file, value); };

beforeEach(() => {
  setUp();
  // The shared made-up episode skips its history, sources and fact-check, so add them.
  const script = readFileSync(join(data, "concepts/active", SLUG, "script.md"), "utf8");
  writeFileSync(join(here, "script.md"), script);
  const production = readProduction(root, SLUG)!;
  writeProduction(root, SLUG, { ...production, script: { ...production.script, sha256: sha256(script), said: "yes" } });
  const steps = ["idea", "researched", "scripted", "script_approved"].map((status) => ({ status, at: AT, ...(status === "script_approved" && { approval: { by: "Robyn", link: "x" } }) }));
  edit("status.json", (s) => { s.history = steps; });
  edit("rights.json", (r) => { for (const e of r) e.date_retrieved = "2026-01-01"; });
  const ids = [...new Set(script.match(/\bS\d+(?=\])/g))];
  writeJson(here, "sources.json", [...new Set([...ids, "S1", "S2", "S3"])].map((id) => ({ id, title: id, url: `https://example.com/${id}`, type: "primary" })));
  writeFileSync(join(here, "factcheck.md"), "# Fact-check: pass\n");
});

test("a clean episode passes, and auditing changes nothing", () => {
  const state = () => readdirSync(root, { recursive: true, encoding: "utf8" }).sort().map((f) => `${f} ${statSync(join(root, f)).mtimeMs}`);
  const before = state();
  assert.deepEqual(broken(), []);
  assert.deepEqual(state(), before);
  assert.deepEqual(episodes(root), [SLUG]);
});

test("a skipped gate, the wrong approver and a changed script are caught", () => {
  edit("status.json", (s) => { s.history.splice(2, 1); });
  assert.match(broken().join("\n"), /can't move from researched to script_approved/);
  edit("status.json", (s) => { s.history.at(-1).approval.by = "Claude"; s.status = "produced"; });
  writeFileSync(join(here, "script.md"), "## Cold open\n\nNew words [S1].\n");
  const found = broken().join("\n");
  for (const wanted of [/approved by Claude, not Robyn/, /history ends at script_approved/, /backlog\.csv says script_approved/, /isn't the wording Robyn approved/, /Robyn hasn't approved the video/]) assert.match(found, wanted);
});

test("a storyboard changed after approval, and a build without one, are caught", () => {
  edit("storyboard.json", (b) => { b.shots[0].why = "Something else"; });
  assert.match(broken().join("\n"), /storyboard changed after/);
  edit("production.json", (p) => { p.approvals.storyboard = null; p.stages.render = { inputs: "x", at: AT }; });
  assert.match(broken().join("\n"), /no approved storyboard/);
});

test("rights gaps are caught", () => {
  writeFileSync(join(here, "assets/stray.jpg"), "x");
  edit("rights.json", (r) => { r[0].rights_statement = "All rights reserved"; r[0].source_url = ""; r[1].file = "assets/gone.mp4"; r[1].ai_generated = true; });
  writeJson(here, "metadata.json", { containsSyntheticMedia: true });
  const found = broken().join("\n");
  for (const wanted of [/stray\.jpg has no entry/, /all rights reserved/, /no source link/, /file is gone/, /no prompt logged/, /uses assets\/2\.mp4, which isn't/, /wrong AI flag. It should be false/]) assert.match(found, wanted);
});

test("source gaps are caught", () => {
  writeJson(here, "sources.json", [{ id: "S1", title: "One", url: "", type: "secondary" }]);
  writeFileSync(join(here, "factcheck.md"), "# Fact-check: fail\n");
  writeFileSync(join(here, "script.md"), "## Cold open\n\nIt came by train [S9]. [TODO: check]\n");
  const found = broken().join("\n");
  for (const wanted of [/has 0 primary/, /S1 \(One\) has no link/, /cites S9/, /\[TODO\]/, /no passing fact-check/]) assert.match(found, wanted);
});

test("secrets, media and finance records in git are caught", () => {
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { stdio: "ignore" });
  git("init");
  mkdirSync(join(root, "receipts"));
  for (const f of [".env", ".env.example", "a.mp4", "receipts/a.pdf", "fine.md"]) writeFileSync(join(root, f), "x");
  git("add", "-f", ".env", ".env.example", "a.mp4", "receipts/a.pdf", "fine.md");
  assert.deepEqual(auditRepo(root).map((f) => f.text.split(" ")[0]), [".env", "a.mp4", "receipts/a.pdf"]);
});
