import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, sep } from "node:path";
import { loadLibrary } from "./library.ts";
import { stampOf } from "./concept.ts";
import { allPages, pageText } from "./pages.ts";
import type { SiteData } from "./pages.ts";
import { FOLDERS } from "./schema.ts";
import type { Playlist, Run } from "./schema.ts";
import { REPO, parseCsv, readJson } from "./store.ts";
import { validate } from "./validate.ts";
import { boardFiles, loadVideos, thumbFiles } from "./video.ts";

const DESKTOP = join(homedir(), "Desktop/Yesterdays Everything");
export const DEFAULT_SITE = join(DESKTOP, "Concept Collection");
export const DEFAULT_LIBRARY = join(DESKTOP, "Playlists Assets");
export const DEFAULT_EPISODES = join(REPO, "episodes");
/** The guide to every skill and agent. The "How this works" page comes from it. */
export const DEFAULT_GUIDE = join(REPO, "skills/README.md");
export const DEFAULT_KIT = join(DESKTOP, "Branding/yesterdays-everything-brand-kit");

/** Copied from the brand kit on every build, and never kept in this repo. */
export const KIT_FILES = [
  "tokens.css", "assets/Navy-and-coral/navy-horizontal.svg", "assets/Navy-and-coral/navy-mark.svg",
  "fonts/BigShoulders-Black.woff2", "fonts/barlow-latin-400-normal.woff2", "fonts/barlow-latin-500-normal.woff2", "fonts/barlow-latin-600-normal.woff2",
  "fonts/OFL-Barlow.txt", "fonts/OFL-BigShoulders.txt",
];
const OWN = join(import.meta.dirname, "../site");
const FOLDER = "site-files";
/** The list of files this script made. It's how a rebuild knows what it may replace. */
const MANIFEST = `${FOLDER}/made-by-concept-collector.json`;

function readCsv(data: string, file: string): Record<string, string>[] {
  const [header = [], ...rows] = parseCsv(readFileSync(join(data, file), "utf8"));
  return rows.map((cells) => Object.fromEntries(header.map((name, i) => [name, cells[i] ?? ""])));
}

function loadData(data: string, library?: string, episodes?: string, guide = DEFAULT_GUIDE): SiteData {
  const playlists = readJson<Playlist[]>(data, "playlists.json");
  return {
    guide: existsSync(guide) ? readFileSync(guide, "utf8") : "", playlists, library: loadLibrary(library), videos: loadVideos(episodes),
    topics: Object.fromEntries(playlists.map((p) => [p.id, readFileSync(join(data, "topics", `${p.id}.md`), "utf8")])),
    ideas: readJson(data, "ideas.json"), sources: readJson(data, "sources.json"), calendar: readJson(data, "calendar.json"), corrections: readJson(data, "corrections.json"),
    keywords: readCsv(data, "keywords.csv"), youtube: readCsv(data, "logs/youtube.csv"),
    runs: readFileSync(join(data, "logs/runs.jsonl"), "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Run),
    concepts: FOLDERS.flatMap((folder) => readdirSync(join(data, "concepts", folder), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => {
      const dir = join(data, "concepts", folder, e.name);
      const has = (file: string) => existsSync(join(dir, file));
      return {
        folder, stamp: stampOf(dir), concept: readJson(dir, "concept.json"),
        script: has("script.md") ? readFileSync(join(dir, "script.md"), "utf8") : null, assets: has("asset-search.json") ? readJson(dir, "asset-search.json") : null,
      };
    })),
  };
}

const filesIn = (dir: string): string[] => existsSync(dir)
  ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory() && e.name !== ".DS_Store").map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join("/")).sort()
  : [];

/** Builds the whole site. Only replaces or removes files it made before, and returns any others it found. */
export function buildSite({ data, site, kit, library, episodes, guide }: { data: string; site: string; kit: string; library?: string; episodes?: string; guide?: string }): { pages: number; notOurs: string[] } {
  const { errors } = validate(data);
  if (errors.length) throw new Error(`Fix these before building the site:\n${errors.join("\n")}`);
  const missing = KIT_FILES.filter((file) => !existsSync(join(kit, file)));
  if (missing.length) throw new Error(`The brand kit in ${kit} is missing ${missing.join(", ")}`);

  const loaded = loadData(data, library, episodes, guide);
  const pages = allPages(loaded);
  const output = new Map<string, (target: string) => void>(pages.map((p) => [p.path, (target) => writeFileSync(target, pageText(p))]));
  // tokens.css looks for its fonts in a fonts folder next to it.
  for (const file of KIT_FILES) output.set(`${FOLDER}/${file.startsWith("fonts/") ? file : basename(file)}`, (target) => copyFileSync(join(kit, file), target));
  for (const file of ["site.css", "site.js", "library.js", "state.js"]) output.set(`${FOLDER}/${file}`, (target) => copyFileSync(join(OWN, file), target));

  for (const { preview } of loaded.library) {
    if (preview) output.set(`${FOLDER}/previews/${preview.name}`, (target) => { if (!existsSync(target) || statSync(target).size !== statSync(preview.from).size) copyFileSync(preview.from, target); });
  }

  for (const { from, name } of loaded.videos.flatMap((v) => [...thumbFiles(v), ...boardFiles(v)])) output.set(`${FOLDER}/videos/${name}`, (target) => copyFileSync(from, target));

  // Only trust names that are really in the site folder, so an edited list can't reach files elsewhere.
  const found = filesIn(site);
  const listed = existsSync(join(site, MANIFEST)) ? new Set(readJson<string[]>(site, MANIFEST)) : new Set<string>();
  const ours = new Set(found.filter((file) => listed.has(file) || file === MANIFEST));
  const notOurs = found.filter((file) => !ours.has(file));
  const making = [...output.keys()].filter((file) => !notOurs.includes(file));

  const saveList = (files: Iterable<string>) => {
    mkdirSync(join(site, FOLDER), { recursive: true });
    writeFileSync(join(site, MANIFEST), JSON.stringify([...new Set(files)].sort(), null, 2) + "\n");
  };
  // Saved before and after, so a build that stops halfway still knows its own files.
  saveList([...ours, ...making]);
  for (const file of making) {
    mkdirSync(dirname(join(site, file)), { recursive: true });
    output.get(file)!(join(site, file));
  }
  for (const file of ours) {
    if (output.has(file) || file === MANIFEST) continue;
    rmSync(join(site, file));
    for (let dir = dirname(join(site, file)); dir !== site && !readdirSync(dir).length; dir = dirname(dir)) rmdirSync(dir);
  }
  saveList(making);
  return { pages: pages.length, notOurs };
}
