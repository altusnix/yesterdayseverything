import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { defineAgent } from "./agent.ts";
import { parseCsv, readBacklog, slugify } from "./backlog.ts";
import { ROOT, loadEnv, pipelineEnabled, testMode } from "./env.ts";
import { createEpisode, moveEpisode, readEpisode } from "./episode.ts";
import { STATUSES, checkMove } from "./status.ts";

const approval = { by: "Robyn", link: "https://example.com/pull/1" };
const HEADER = "id,series,title,status,notes\n";
const saved = { ...process.env };
let root = "";

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ye-"));
  cpSync(join(ROOT, "backlog"), join(root, "backlog"), { recursive: true });
  writeFileSync(join(root, "backlog/backlog.csv"), HEADER + '1,Homes,"A house, by ""mail""",idea,Pilot\n2,Places,Fordlândia,idea,\n');
});
// Restore in place: loadEnvFile writes to the real process.env, not a copy.
afterEach(() => {
  for (const name of Object.keys(process.env)) if (!(name in saved)) delete process.env[name];
  Object.assign(process.env, saved);
});

test("the real backlog keeps its 50 episodes, numbered in order, with unique slugs", () => {
  const rows = readBacklog(ROOT);
  assert.deepEqual(rows.map((r) => r.id), rows.map((_, i) => String(i + 1)));
  assert.ok(rows.length >= 50);
  assert.equal(new Set(rows.map((r) => slugify(r.title))).size, rows.length);
  for (const row of rows) assert.ok(STATUSES.includes(row.status) && row.series && row.title && row.notes);
});

test("slugs drop accents, quotes and punctuation", () => {
  assert.equal(slugify("Fordlândia: Henry Ford's town"), "fordlandia-henry-fords-town");
});

test("status moves one step at a time and never skips", () => {
  for (const from of STATUSES) for (const to of STATUSES) {
    const next = STATUSES.indexOf(to) === STATUSES.indexOf(from) + 1;
    const rejection = from === "uploaded_private" && to === "produced";
    if (next || rejection) checkMove(from, to, approval);
    else assert.throws(() => checkMove(from, to, approval));
  }
});

test("both gates need an approval", () => {
  assert.throws(() => checkMove("scripted", "script_approved"), /Only Robyn/);
  assert.throws(() => checkMove("uploaded_private", "publish_approved", { by: "Robyn", link: " " }), /Only Robyn/);
});

test("a move updates the episode and the backlog, and keeps commas and quotes", () => {
  const { slug } = createEpisode(root, "1");
  moveEpisode(root, slug, "researched");
  assert.equal(readEpisode(root, slug).status, "researched");
  assert.equal(readFileSync(join(root, "backlog/backlog.csv"), "utf8"),
    HEADER + '1,Homes,"A house, by ""mail""",researched,Pilot\n2,Places,Fordlândia,idea,\n');
  assert.throws(() => moveEpisode(root, slug, "script_approved", approval));
  assert.equal(readEpisode(root, slug).status, "researched");
});

test("an episode folder is never overwritten, and odd slugs are refused", () => {
  createEpisode(root, "1");
  assert.throws(() => createEpisode(root, "1"), /already exists/);
  assert.throws(() => readEpisode(root, "../secrets"), /Not a valid/);
});

test("agents stop first when the pipeline is off", async () => {
  let ran = 0;
  const agent = defineAgent({ name: "demo", needs: "idea", run: async () => { ran++; } });
  delete process.env.PIPELINE_ENABLED;
  await assert.rejects(agent(undefined, root), /PIPELINE_ENABLED is off/);
  process.env.PIPELINE_ENABLED = "true";
  const { slug } = createEpisode(root, "2");
  await agent(slug, root);
  moveEpisode(root, slug, "researched");
  await assert.rejects(agent(slug, root), /needs status idea/);
  assert.equal(ran, 1);
});

test("every agent folder checks the switch", async () => {
  delete process.env.PIPELINE_ENABLED;
  for (const name of ["research", "script", "factcheck", "assets", "voice", "thumbs", "metadata", "upload", "analytics"]) {
    const { default: agent } = await import(`../${name}/index.ts`);
    await assert.rejects(agent("any-slug", root), new RegExp(`${name} stopped`));
  }
});

test("blank .env values count as not set, and the safe settings are the defaults", () => {
  const file = join(root, "test.env");
  writeFileSync(file, "ANTHROPIC_API_KEY=\nPIPELINE_ENABLED=\nVIDEO_OUTPUT_DIR=/tmp/a b\n");
  for (const name of ["ANTHROPIC_API_KEY", "PIPELINE_ENABLED", "VIDEO_OUTPUT_DIR"]) delete process.env[name];
  loadEnv(file);
  assert.equal("ANTHROPIC_API_KEY" in process.env, false);
  assert.equal(process.env.VIDEO_OUTPUT_DIR, "/tmp/a b");
  assert.equal(pipelineEnabled({}), false);
  assert.equal(testMode({}), true);
  assert.equal(parseCsv("a,b\r\n").length, 1);
});
