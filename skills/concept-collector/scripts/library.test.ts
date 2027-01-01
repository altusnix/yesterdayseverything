import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { dataFolder, finishedConcept, tempDir, writeConcept } from "./fixtures.ts";
import { listItem, loadLibrary, readMarks, setMark } from "./library.ts";
import { librarySite } from "./serve.ts";
import { stampOf } from "./concept.ts";
import { KIT_FILES, buildSite } from "./site.ts";
import { writeJson } from "./store.ts";

const SLUG = "a-made-up-house";
const row = (uid: string, more = {}) => ({
  uid, title: `Asset ${uid}`, creator: "", date: "1920", collection: "A library", url: "https://example.com/a", rights: "Public domain", status: "use", kind: "image", type: "Photo",
  keywords: [], uses: ["Shorts"], width: 100, height: 100, thumb_file: "thumbs/001.jpg", found_by: [{ term: "house", archive: "loc" }], ...more,
});
function folders() {
  const [library, kit, site, data] = [tempDir(), tempDir(), tempDir(), dataFolder()];
  for (const file of KIT_FILES) { mkdirSync(dirname(join(kit, file)), { recursive: true }); writeFileSync(join(kit, file), "kit"); }
  writeConcept(data, finishedConcept());
  const run = join(library, "Search history/runs/run-1");
  mkdirSync(join(run, "thumbs"), { recursive: true });
  writeFileSync(join(run, "thumbs/001.jpg"), "picture");
  // An old search: it only knows the topic's title.
  writeJson(run, "run.json", { id: "run-1", at: "2026-01-02", episode: "A made-up house", playlist: "Housing", concept: { fact: "Old" }, results: [
    row("a:off", { fit: "off", fit_why: "Wrong state" }), row("a:plan", { title: "A <b>house</b> plan", fit: "proves" }), row("a:new")] });
  writeJson(join(library, "Search history"), "history.json", { runs: ["run-1"], items: { "a:plan": { saved_as: "Housing/Images/plan.jpg" }, "a:off": { saved_as: "Housing/Images/off.jpg" } } });
  return { library, kit, site, data };
}
const read = (site: string, file: string) => readFileSync(join(site, file), "utf8");
const cardOf = (html: string, uid: string) => html.split('<li class="asset"').find((c) => c.includes(`data-uid="${uid}"`))!;

test("finds join their concept, with the best ones first and off topic last", () => {
  const { library } = folders();
  const all = loadLibrary(library);
  assert.deepEqual(all.map((a) => a.uid), ["a:plan", "a:new", "a:off"]);
  assert.ok(all.every((a) => a.concept === SLUG));
  assert.deepEqual(loadLibrary(join(library, "nope")), []);
});

test("the library and the concept's Assets tab show each find once, escaped, with its picture", () => {
  const f = folders();
  buildSite(f);
  for (const page of ["library.html", `housing/${SLUG}/assets.html`]) {
    const html = read(f.site, page);
    assert.equal(html.match(/<li class="asset"/g)?.length, 3, page);
    assert.doesNotMatch(html, /A <b>house/);
    assert.match(cardOf(html, "a:plan"), /data-status="active top saved"/);
    assert.doesNotMatch(cardOf(html, "a:off"), /active/);
  }
  assert.match(read(f.site, "index.html"), /href="library.html">Library/);
  assert.match(read(f.site, `housing/${SLUG}/assets.html`), /<h2 id="for-house-plan">/);
  assert.match(read(f.site, `housing/${SLUG}/index.html`), /2 saved, 1 top pick and 0 used/);
  assert.ok(existsSync(join(f.site, "site-files/previews/run-1-001.jpg")));
});

test("a library card links to its concept's Assets tab, and only names a concept the site doesn't have", () => {
  const f = folders();
  buildSite(f);
  assert.match(cardOf(read(f.site, "library.html"), "a:plan"), new RegExp(`<a class="concept" href="housing/${SLUG}/assets.html"><svg`));
  assert.doesNotMatch(read(f.site, `housing/${SLUG}/assets.html`), /class="concept"/);
  const run = join(f.library, "Search history/runs/run-1");
  writeJson(run, "run.json", { ...JSON.parse(read(run, "run.json")), episode: "A lost barn" });
  buildSite(f);
  const card = cardOf(read(f.site, "library.html"), "a:plan");
  assert.match(card, /<p class="concept">.*A lost barn/);
  assert.doesNotMatch(card, /<a class="concept"/);
});

test("a find goes under its closest match on the asset list", () => {
  const item = (term: string, backup = "") => ({ term, backup, shows: "", fact: "", years: "", places: [], oldNames: [], avoid: [] });
  const list = [item("house"), item("house plan", "floor drawing"), item("barn")];
  const [plan] = loadLibrary(folders().library);
  assert.equal(listItem(plan!, list)?.term, "house plan");
  assert.equal(listItem({ ...plan!, found_by: [{ term: "x", archive: "loc", asset: "barn" }] }, list)?.term, "barn");
  assert.equal(listItem({ ...plan!, title: "A lake" }, list), undefined);
});

test("a mark is kept per concept, can be undone, and never touches the search history", () => {
  const { library } = folders();
  const before = read(library, "Search history/history.json");
  const mark = (uid: string, name: "star" | "used" | "declined", on: boolean) => setMark(library, "2026-01-05", { concept: SLUG, uid, mark: name, on });
  assert.deepEqual(mark("a:plan", "used", true), { used: "2026-01-05" });
  assert.deepEqual(mark("a:plan", "star", false), { used: "2026-01-05", star: false });
  assert.deepEqual(mark("a:plan", "used", false), { star: false });
  assert.deepEqual(mark("a:new", "declined", true), { declined: true });
  assert.equal(loadLibrary(library).at(-1)?.mark.declined ?? loadLibrary(library).at(-2)?.mark.declined, true);
  assert.deepEqual(mark("a:new", "declined", false), {});
  assert.throws(() => mark("a:nope", "used", true), /isn't in the library/);
  assert.throws(() => setMark(library, "", { concept: "__proto__", uid: "a:plan", mark: "used", on: true }), /isn't in the library/);
  assert.equal(read(library, "Search history/history.json"), before);
});

test("the server saves a click, refreshes the page, and refuses everyone else", async (t) => {
  const f = folders();
  const server = librarySite(f);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const home = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${home}/api/marks`, { method: "POST", headers: { "content-type": "application/json", origin: home, ...headers }, body: JSON.stringify(body) });
  const click = { concept: SLUG, uid: "a:new", mark: "declined", on: true };
  assert.match(cardOf(await (await fetch(`${home}/library.html`)).text(), "a:new"), /data-status="active found"/);
  assert.equal((await post(click, { origin: "https://example.com" })).status, 403);
  assert.equal((await post(click, { "content-type": "text/plain" })).status, 403);
  assert.equal((await post({ ...click, mark: "delete" })).status, 400);
  assert.deepEqual(readMarks(f.library), {});
  assert.deepEqual(await (await post(click)).json(), { declined: true });
  assert.match(cardOf(await (await fetch(`${home}/library.html`)).text(), "a:new"), /data-status="found declined"/);
  assert.equal((await fetch(`${home}/`)).status, 200);
  assert.equal((await fetch(`${home}/%2e%2e%2f${encodeURIComponent("../etc/passwd")}`)).status, 404);
  const strange = await new Promise<number>((done) => request(`${home}/`, { headers: { host: "example.com" } }, (r) => { r.resume(); done(r.statusCode!); }).end());
  assert.equal(strange, 403);
});

test("the server saves a concept's state, shows it right away, and refuses other sites", async (t) => {
  const f = folders();
  const server = librarySite(f);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const home = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const dir = join(f.data, "concepts/active", SLUG);
  const post = (more: object, origin = home) => fetch(`${home}/api/state`, {
    method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ concept: SLUG, step: "script", state: "needs-approval", seen: stampOf(dir), note: "Fix a line", ...more }) });
  const page = async () => (await fetch(`${home}/housing/${SLUG}/script.html`)).text();
  assert.match(await page(), /<b>Script:<\/b> Accepted/);
  assert.equal((await post({}, "https://example.com")).status, 403);
  assert.equal((await post({ note: "" })).status, 400);
  assert.equal((await post({ concept: "../../etc" })).status, 400);
  assert.deepEqual(await (await post({})).json(), { step: "script", state: "needs-approval" });
  assert.match(await page(), /<b>Script:<\/b> Needs approval/);
  assert.equal((await post({ state: "accepted", note: "" })).status, 200);
  assert.match(await page(), /<b>Script:<\/b> Accepted/);
});
