import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join } from "node:path";
import { BRANDING, KIT, LOOKS, colors, group, guidePages, inside, pieces } from "./kit.ts";
import { guidePage, homePage, lookPage, messagePage, sharedPage } from "./pages.ts";

const PORT = 8794;
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".py": "text/plain; charset=utf-8",
};
const PAGE_POLICY = "default-src 'none'; img-src 'self'; media-src 'self'; font-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

function send(res: ServerResponse, status: number, html: string): void {
  res.writeHead(status, { "content-type": TYPES[".html"]!, "content-security-policy": PAGE_POLICY });
  res.end(html);
}

const notFound = (res: ServerResponse) => send(res, 404, messagePage("Page not found", "That page or file isn’t in the Branding folder."));

async function sendFile(req: IncomingMessage, res: ServerResponse, file: string): Promise<void> {
  const info = await stat(file);
  const type = TYPES[extname(file).toLowerCase()];
  if (!info.isFile() || !type) return notFound(res);
  const headers = { "content-type": type, "accept-ranges": "bytes" };

  // Safari only plays video from a server that answers range requests.
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  let start = 0;
  let end = info.size - 1;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end) {
      res.writeHead(416, { "content-range": `bytes */${info.size}` });
      res.end();
      return;
    }
    res.writeHead(206, { ...headers, "content-range": `bytes ${start}-${end}/${info.size}`, "content-length": end - start + 1 });
  } else {
    res.writeHead(200, { ...headers, "content-length": info.size });
  }
  if (req.method === "HEAD" || info.size === 0) return void res.end();
  createReadStream(file, { start, end }).on("error", () => res.destroy()).pipe(res);
}

async function route(root: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  // Only answers to its own local names, so another website can't reach it through your browser.
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? "")) return void res.writeHead(403).end();
  if (req.method !== "GET" && req.method !== "HEAD") return void res.writeHead(405, { allow: "GET, HEAD" }).end();
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");

  let path: string;
  try {
    path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  } catch {
    return notFound(res);
  }
  if (path === "/viewer.css") return sendFile(req, res, join(import.meta.dirname, "viewer.css"));

  if (!(await inside(root, KIT))) {
    return send(res, 503, messagePage("Can’t find your brand kit", `It should be at ${join(root, KIT)}. If you moved or renamed it, tell Claude the new place.`));
  }
  if (path.startsWith("/files/")) {
    const file = await inside(root, path.slice("/files/".length));
    return file ? sendFile(req, res, file) : notFound(res);
  }

  const guide = await guidePages(root);
  const nav = { path, guide };
  if (path === "/") return send(res, 200, homePage(nav));
  if (path === "/shared") {
    const [objects, photos, logos, drawings] = await Promise.all([
      pieces(root, "assets/Objects"),
      pieces(root, "photos"),
      pieces(root, "assets/One-color", "one-"),
      pieces(root, "assets/Series-line", "series-"),
    ]);
    return send(res, 200, sharedPage(nav, objects, photos, logos, drawings));
  }
  const look = LOOKS.find((l) => path === `/looks/${l.id}`);
  if (look) {
    const rules = guide.find((g) => g.slug === look.guide)?.text ?? "";
    return send(res, 200, lookPage(nav, look, colors(rules), group(await pieces(root, `assets/${look.folder}`, `${look.id}-`))));
  }
  const page = guide.find((g) => path === `/guide/${g.slug}`);
  return page ? send(res, 200, guidePage(nav, page)) : notFound(res);
}

export function brandViewer(root = BRANDING): Server {
  return createServer((req, res) => {
    route(root, req, res).catch((error: unknown) => {
      console.error(error);
      if (res.headersSent) res.destroy();
      else send(res, 500, messagePage("Something went wrong", "The details are in the terminal window running the viewer."));
    });
  });
}

if (import.meta.main) {
  brandViewer()
    .on("error", (error: NodeJS.ErrnoException) => {
      console.error(error.code === "EADDRINUSE" ? `Already running, or port ${PORT} is busy. Try http://localhost:${PORT}` : error.message);
      process.exitCode = 1;
    })
    .listen(PORT, "127.0.0.1", () => console.log(`Your brand kit is at http://localhost:${PORT}\nPress Control-C to stop.`));
}
