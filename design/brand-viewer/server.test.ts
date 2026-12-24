import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { KIT, LOOKS, colors, group } from "./kit.ts";
import { brandViewer } from "./server.ts";

let base: string;
let port: number;
const server = () => brandViewer(join(base, "Branding"));
let running: ReturnType<typeof server>;

/** Sends the path exactly as written. fetch() would tidy "../" away before it reached the server. */
function get(path: string, headers: Record<string, string> = {}, method = "GET") {
  return new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((resolve, reject) => {
    request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk)).on("end", () => resolve({ status: res.statusCode!, body, headers: res.headers }));
    }).on("error", reject).end();
  });
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), "brand-viewer-"));
  const kit = join(base, "Branding", KIT);
  for (const folder of [...LOOKS.map((l) => l.folder), "Objects", "One-color", "Series-line"]) await mkdir(join(kit, "assets", folder), { recursive: true });
  await mkdir(join(kit, "photos"));
  await writeFile(join(base, "secret.txt"), "secret");
  await writeFile(join(base, "Branding", ".hidden.txt"), "secret");
  await symlink(join(base, "secret.txt"), join(kit, "link.txt"));
  await writeFile(join(kit, "README.md"), "Hello <script>alert(1)</script>\n");
  await writeFile(join(kit, "1-navy-and-coral.md"), "# 1. Navy and coral\n\n| Color | Hex | RGB | Use |\n| --- | --- | --- | --- |\n| Navy | #1E2A72 | 30 42 114 | Left half |\n");
  await writeFile(join(kit, "assets/Navy-and-coral/navy-opening.mp4"), "0123456789");
  await writeFile(join(kit, "assets/Navy-and-coral/navy-brand-new.png"), "x");
  running = server();
  await new Promise<void>((done) => running.listen(0, "127.0.0.1", done));
  port = (running.address() as AddressInfo).port;
});
after(async () => {
  running.close();
  await rm(base, { recursive: true });
});

test("every kind of page opens", async () => {
  for (const path of ["/", "/shared", "/looks/navy", "/looks/torn", "/looks/press", "/guide/README", "/guide/1-navy-and-coral", "/viewer.css"]) {
    assert.equal((await get(path)).status, 200, path);
  }
  assert.equal((await get("/nope")).status, 404);
});

test("nothing outside the Branding folder can be opened", async () => {
  for (const path of ["/files/../secret.txt", "/files/%2e%2e/secret.txt", "/files/..%2fsecret.txt", `/files/${KIT}/link.txt`, "/files/.hidden.txt", "/files//etc/hosts", "/files/%00", "/files/%"]) {
    const res = await get(path);
    assert.equal(res.status, 404, path);
    assert.ok(!res.body.includes("secret\n") && res.body !== "secret", path);
  }
});

test("other hosts and other methods are refused", async () => {
  assert.equal((await get("/", { host: "example.com" })).status, 403);
  assert.equal((await get("/", {}, "POST")).status, 405);
});

test("videos can be read in parts", async () => {
  const url = `/files/${KIT}/assets/Navy-and-coral/navy-opening.mp4`;
  const part = await get(url, { range: "bytes=2-4" });
  assert.deepEqual([part.status, part.body, part.headers["content-range"]], [206, "234", "bytes 2-4/10"]);
  assert.equal((await get(url, { range: "bytes=-3" })).body, "789");
  assert.equal((await get(url, { range: "bytes=50-" })).status, 416);
});

test("a new file shows up, and HTML in a guide page is shown as text", async () => {
  assert.match((await get("/looks/navy")).body, /navy-brand-new\.png/);
  assert.ok(!(await get("/guide/README")).body.includes("<script>"));
  assert.deepEqual(group([{ name: "brand-new", files: ["a"] }])[0]?.title, "More pieces");
  assert.deepEqual(colors("| Navy | #1E2A72 | 30 42 114 | Left half |"), [{ name: "Navy", hex: "#1E2A72", use: "Left half" }]);
});

test("a missing folder explains itself", async () => {
  const empty = brandViewer(join(base, "gone"));
  await new Promise<void>((done) => empty.listen(0, "127.0.0.1", done));
  const res = await fetch(`http://127.0.0.1:${(empty.address() as AddressInfo).port}/`);
  assert.equal(res.status, 503);
  assert.match(await res.text(), /Can’t find your brand kit/);
  empty.close();
});
