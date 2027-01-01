import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { dataFolder, finishedConcept, idea, tempDir, writeConcept } from "./fixtures.ts";
import { SHOWN } from "./guide.ts";
import { MENU } from "./html.ts";
import { KIT_FILES, buildSite } from "./site.ts";
import { writeJson } from "./store.ts";

function kitFolder(): string {
  const kit = tempDir();
  for (const file of KIT_FILES) {
    mkdirSync(dirname(join(kit, file)), { recursive: true });
    writeFileSync(join(kit, file), file.endsWith("tokens.css") ? '@font-face { src: url("fonts/BigShoulders-Black.woff2"); }' : "kit");
  }
  return kit;
}
const kit = kitFolder();
const build = (data: string, site = tempDir()) => ({ site, ...buildSite({ data, site, kit }) });
const filesIn = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name))).sort();
const pagesIn = (site: string) => filesIn(site).filter((f) => f.endsWith(".html"));
const read = (site: string, file: string) => readFileSync(join(site, file), "utf8");

function fullData(): string {
  const data = dataFolder();
  writeConcept(data, finishedConcept());
  writeJson(data, "ideas.json", [idea("one", { title: "<b>Bold</b> & \"quoted\"", links: ["https://example.com/a?b=1&c=2"] })]);
  writeJson(data, "calendar.json", [{ id: "one", playlist: "housing", date: "1920-01-02", event: "A day", source: "S1" }]);
  writeJson(data, "corrections.json", [{ id: "C1", concept: "a-made-up-house", date: "2026-02-01", wrong: "1921", fix: "1920", source: "S1" }]);
  return data;
}

test("every link and file on every page exists", () => {
  const { site } = build(fullData());
  const pages = pagesIn(site);
  assert.ok(pages.length >= 15);
  for (const page of pages) {
    const html = read(site, page);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${page} uses an id twice`);
    for (const [, link = ""] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      if (/^https?:/.test(link)) continue;
      const [path = "", hash] = link.split("#");
      const target = path ? join(site, dirname(page), path) : join(site, page);
      assert.ok(existsSync(target) && !link.startsWith("/") && !path.endsWith("/"), `${page} links to ${link}`);
      if (hash) assert.ok(readFileSync(target, "utf8").includes(` id="${hash}"`), `${page} links to ${link}, which has no such spot`);
    }
  }
});

test("each page has its own title and description, and loads nothing from the internet", () => {
  const { site } = build(fullData());
  const seen = new Set<string>();
  for (const page of pagesIn(site)) {
    const html = read(site, page);
    for (const pattern of [/<title>([^<]+)<\/title>/, /<meta name="description" content="([^"]+)"/]) {
      const text = pattern.exec(html)?.[1];
      assert.ok(text && !seen.has(text), `${page} needs its own title and description, not "${text}"`);
      seen.add(text);
    }
    assert.doesNotMatch(html, /<(script|link|img)[^>]+(src|href)="https?:/);
    assert.equal([...html.matchAll(/<h1[ >]/g)].length, 1, `${page} needs one h1`);
  }
  assert.doesNotMatch(read(site, "site-files/site.js"), /fetch\(|XMLHttpRequest|import /);
});

test("the menu reaches every main page once, and marks the page you're on and its group", () => {
  const { site } = build(fullData());
  const main = pagesIn(site).filter((page) => !page.includes("/"));
  const links = MENU.flatMap(([target]) => typeof target === "string" ? [target] : target.map(([href]) => href));
  assert.deepEqual([...links].sort(), main);
  for (const page of main) {
    const nav = /<nav aria-label="Main">[\s\S]*?<\/nav>/.exec(read(site, page))![0];
    assert.deepEqual([...nav.matchAll(/href="([^"]+)" aria-current="page"/g)].map((m) => m[1]), [page]);
    const group = MENU.find(([target]) => typeof target !== "string" && target.some(([href]) => href === page))?.[1];
    assert.deepEqual([...nav.matchAll(/<summary aria-current="true">([^<]+)/g)].map((m) => m[1]), group ? [group] : []);
  }
});

test("text from the data is escaped", () => {
  const html = read(build(fullData()).site, "ideas.html");
  assert.doesNotMatch(html, /<b>Bold/);
  assert.match(html, /&lt;b&gt;Bold&lt;\/b&gt; &amp; &quot;quoted&quot;/);
});

test("a finished concept shows its labels in words", () => {
  const { site } = build(fullData());
  const page = (name: string) => read(site, `housing/a-made-up-house/${name}.html`);
  assert.match(page("index"), /AI draft/);
  assert.match(page("index"), /Approved by Robyn, Jan 3, 2026/);
  for (const word of ["Fact", "Disputed", "Opinion", "About 1920"]) assert.match(page("facts"), new RegExp(word));
  assert.match(page("sources"), /Primary/);
  assert.match(page("script"), /<a href="sources.html#S1">\[S1\]<\/a>/);
  assert.match(page("script"), /3,300 words/);
  assert.match(page("script"), /passed/i);
  assert.match(page("keywords"), /house plan/);
});

test("an unstarted concept shows placeholders and what it's waiting on", () => {
  const data = dataFolder();
  const concept = finishedConcept();
  concept.approvals = { pitch: null, concept: null, script: null };
  concept.finished = null;
  for (const key of Object.keys(concept.sections) as (keyof typeof concept.sections)[]) concept.sections[key] = null;
  const dir = join(data, "concepts/active", concept.slug);
  mkdirSync(dir, { recursive: true });
  writeJson(dir, "concept.json", concept);
  const { site } = build(data);
  for (const page of ["index", "facts", "sources", "script", "keywords"]) assert.match(read(site, `housing/a-made-up-house/${page}.html`), /Placeholder:/);
  assert.match(read(site, "index.html"), /Pitch: created/);
  const overview = read(site, "housing/a-made-up-house/index.html");
  assert.doesNotMatch(overview, /Waiting on you</, "nothing waits on Robyn until it's written");
  assert.match(read(site, "index.html"), /0 waiting on you/);
  assert.equal(overview.match(/data-state="later"/g)?.length, 4);
});

test("a saved concept isn't waiting on anyone, and working notes show up", () => {
  const data = dataFolder();
  const concept = finishedConcept();
  concept.approvals.script = null;
  concept.finished = null;
  concept.sections.direction = [{ question: "Whose side?", answer: "The builder's", by: "robyn" }];
  concept.sections.plan = { started: "In Lansing", questions: ["Who drew it?"], chapters: ["The plan"], risks: ["Thin sources"], by: "ai" };
  concept.sections.notes = { people: ["A builder"], places: ["Lansing"], oldNames: ["Ready-cut house"], storyIdeas: ["Follow the train"], by: "ai" };
  writeConcept(data, concept, "saved");
  const { site } = build(data);
  const home = read(site, "index.html");
  assert.match(home, /0 waiting on you/);
  assert.match(home, /Saved for later/);
  assert.match(read(site, "housing/a-made-up-house/index.html"), /Whose side\?[\s\S]*Written by Robyn[\s\S]*Thin sources/);
  assert.match(read(site, "housing/a-made-up-house/facts.html"), /Ready-cut house/);
});

test("moving a concept between folders keeps its links", () => {
  const data = fullData();
  const { site } = build(data);
  const before = filesIn(site);
  renameSync(join(data, "concepts/active/a-made-up-house"), join(data, "concepts/used/a-made-up-house"));
  build(data, site);
  assert.deepEqual(filesIn(site), before);
  assert.match(read(site, "index.html"), /data-status="used"/);
});

test("a new playlist gets its page with no code change", () => {
  const data = dataFolder();
  writeJson(data, "playlists.json", [{ id: "gardens", name: "Gardens", otherNames: [], status: "on", weight: 1, lastChosen: null }]);
  writeFileSync(join(data, "topics/gardens.md"), readFileSync(join(data, "topics/housing.md"), "utf8").replace("# Housing", "# Gardens"));
  const { site } = build(data);
  assert.ok(existsSync(join(site, "gardens/index.html")));
  assert.match(read(site, "playlists.html"), /gardens\/index\.html/);
});

test("rebuilding leaves files it didn't make alone, and says so", () => {
  const data = fullData();
  const site = tempDir();
  writeFileSync(join(site, "ideas.html"), "mine");
  writeFileSync(join(site, "notes.txt"), "mine too");
  assert.deepEqual(build(data, site).notOurs, ["ideas.html", "notes.txt"]);
  assert.deepEqual(build(data, site).notOurs, ["ideas.html", "notes.txt"]);
  assert.equal(read(site, "ideas.html"), "mine");
  assert.equal(read(site, "notes.txt"), "mine too");
});

test("rebuilding clears pages it made that are no longer needed", () => {
  const data = fullData();
  const { site } = build(data);
  writeJson(data, "corrections.json", []);
  renameSync(join(data, "concepts/active/a-made-up-house"), join(tempDir(), "gone"));
  build(data, site);
  assert.ok(!existsSync(join(site, "housing/a-made-up-house")));
  assert.ok(existsSync(join(site, "housing/index.html")));
});

test("a manifest can't point outside the site folder", () => {
  const data = fullData();
  const outer = tempDir();
  const site = join(outer, "site");
  build(data, site);
  writeFileSync(join(outer, "keep.txt"), "keep");
  writeFileSync(join(site, "site-files/made-by-concept-collector.json"), JSON.stringify(["../keep.txt"]));
  build(data, site);
  assert.ok(existsSync(join(outer, "keep.txt")));
});

test("nothing is built from data that doesn't pass", () => {
  const data = dataFolder();
  writeJson(data, "ideas.json", [idea("one", { playlist: "nope" })]);
  const site = tempDir();
  assert.throws(() => build(data, site), /no playlist called nope/);
  assert.deepEqual(filesIn(site), []);
});

test("every page of a concept shows its state and a link to copy", () => {
  const data = dataFolder();
  const concept = finishedConcept();
  concept.approvals.script = null;
  concept.finished = null;
  concept.ready = "script";
  writeConcept(data, concept);
  const { site } = build(data);
  for (const page of pagesIn(site).filter((f) => f.startsWith("housing/a-made-up-house/"))) {
    const html = read(site, page);
    assert.match(html, /<b>Script:<\/b> Needs approval/, page);
    assert.match(html, /Fact-check passed Jan 4, 2026/, page);
    assert.match(html, /data-copy="http:\/\/localhost:8796\/housing\/a-made-up-house\/index\.html"/, page);
    assert.match(html, /site-files\/state\.js/, page);
  }
  assert.match(read(site, "index.html"), /1 waiting on you/);
  assert.match(read(site, "index.html"), /data-state="needs-approval"/);
});

test("the guide becomes a page that covers every skill, with no links to files the site doesn't have", () => {
  const html = read(build(fullData()).site, "how-this-works.html");
  for (const name of SHOWN) assert.ok(html.includes(`>${name}</h2>`), name);
  for (const name of ["concept-collector", "asset-collector", "storyboard-producer", "video-producer", "finance"]) assert.ok(html.includes(`<h3>${name}</h3>`), name);
  assert.doesNotMatch(html, /\.md"|Full instructions|\*\*|`/);
  assert.match(html, /href="how-this-works.html" aria-current="page"/);
});

test("accepting the script doesn't finish a concept: the storyboard and video come next", () => {
  const { site } = build(fullData());
  const html = read(site, "housing/a-made-up-house/index.html");
  assert.match(read(site, "housing/a-made-up-house/storyboard.html"), /The script is approved, so it’s ready/);
  assert.match(read(site, "index.html"), /Storyboard: not started/);
  assert.doesNotMatch(read(site, "index.html"), /Finished/);
  assert.deepEqual([...html.matchAll(/data-part="(\w+)" data-state="([\w-]+)"/g)].map((m) => `${m[1]} ${m[2]}`), ["pitch accepted", "concept accepted", "script accepted", "storyboard not-started", "video later"]);
});
