import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { historyFiles, readMarks, setMark } from "./library.ts";
import { buildSite } from "./site.ts";
import { today } from "./store.ts";
import { recordFiles } from "./video.ts";

// Shows the site on this Mac and saves clicks in the library. It only listens on this computer.

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};
const LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
export interface Folders { data: string; site: string; kit: string; library: string; episodes?: string }

const json = (res: ServerResponse, status: number, value: unknown) => void res.writeHead(status, { "content-type": TYPES[".json"]! }).end(JSON.stringify(value));

async function body(req: IncomingMessage): Promise<string> {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 5000) throw new Error("That's too long");
  }
  return text;
}

export function librarySite(folders: Folders): Server {
  const stamp = () => [...historyFiles(folders.library), ...recordFiles(folders.episodes)].map((f) => (existsSync(f) ? statSync(f).mtimeMs : 0)).join();
  let built = "";
  /** Rebuilds when a search, a save, a click or work on a video has changed something, so no one has to remember to. */
  const refresh = () => {
    const now = stamp();
    if (now === built) return;
    built = now;
    try { buildSite(folders); } catch (error) { console.error(`Showing the last good version. ${error instanceof Error ? error.message : error}`); }
  };

  return createServer(async (req, res) => {
    res.setHeader("cache-control", "no-store");
    res.setHeader("x-content-type-options", "nosniff");
    try {
      // Another website can't reach this through the browser: the address has to be local, and a click has to come from these pages.
      if (!LOCAL.test(req.headers.host ?? "")) return void res.writeHead(403).end();
      const path = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
      if (path === "/api/marks" && req.method === "POST") {
        if (req.headers.origin !== `http://${req.headers.host}` || !req.headers["content-type"]?.startsWith("application/json")) return void res.writeHead(403).end();
        try { return json(res, 200, setMark(folders.library, today(), JSON.parse(await body(req)))); }
        catch (error) { return json(res, 400, { error: error instanceof Error ? error.message : "Not saved" }); }
      }
      if (req.method !== "GET" && req.method !== "HEAD") return void res.writeHead(405).end();
      if (path === "/api/marks") return json(res, 200, readMarks(folders.library));
      const root = resolve(folders.site);
      let file = resolve(join(root, path));
      if (file !== root && !file.startsWith(root + sep)) return void res.writeHead(404).end();
      if (path.endsWith("/")) file = join(file, "index.html");
      if (extname(file) === ".html") refresh();
      const type = TYPES[extname(file).toLowerCase()];
      if (!type || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404, { "content-type": TYPES[".txt"]! }).end("That page isn't here");
      res.writeHead(200, { "content-type": type, "content-length": statSync(file).size });
      if (req.method === "HEAD") return void res.end();
      createReadStream(file).on("error", () => res.destroy()).pipe(res);
    } catch (error) {
      console.error(error);
      if (res.headersSent) res.destroy(); else res.writeHead(500).end();
    }
  });
}
