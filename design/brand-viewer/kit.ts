import { readdir, realpath, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, extname, join, sep } from "node:path";

/** Robyn's originals. This viewer only ever reads them. */
export const BRANDING = join(homedir(), "Desktop/Yesterdays Everything/Branding");
export const KIT = "yesterdays-everything-brand-kit";
export const COMPARE = "Cutouts over bold lettering/index.html";

export const LOOKS = [
  { id: "navy", name: "Navy and coral", folder: "Navy-and-coral", guide: "1-navy-and-coral" },
  { id: "torn", name: "Torn posters", folder: "Torn-posters", guide: "2-torn-posters" },
  { id: "press", name: "Letterpress", folder: "Letterpress", guide: "3-letterpress" },
] as const;
export type Look = (typeof LOOKS)[number];

/** One picture or video. A logo saved as both SVG and PNG is one piece with two files. */
export type Piece = { name: string; files: string[] };
export type Group = { title: string; pieces: Piece[] };

/** First match wins. Anything unmatched lands in "More pieces", so a new file always shows up. */
const GROUPS: [title: string, match: RegExp][] = [
  ["Blank templates", /^blank-|^endscreen/],
  ["Logos", /^(stacked|horizontal|mark)/],
  ["Channel page", /^(banner|profile|watermark)/],
  ["Thumbnails", /^(thumb|short)/],
  ["Opening", /^opening/],
  ["Labels", /^label/],
  ["Series tags", /^tag/],
  ["Series cards", /^series/],
  ["Surfaces", /^surface/],
];
const ORDER = ["Logos", "Channel page", "Thumbnails", "Opening", "Labels", "Series tags", "Series cards", "Blank templates", "Surfaces"];
const MEDIA = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp", ".mp4"]);

/** Resolves a path inside `root`, or null if it is missing, hidden or outside. Follows symlinks first. */
export async function inside(root: string, path: string): Promise<string | null> {
  if (path.includes("\0") || path.split(/[\\/]/).some((part) => part.startsWith("."))) return null;
  try {
    const [base, file] = await Promise.all([realpath(root), realpath(join(root, path))]);
    return file.startsWith(base + sep) ? file : null;
  } catch {
    return null;
  }
}

export async function pieces(root: string, folder: string, prefix = ""): Promise<Piece[]> {
  const found = new Map<string, Piece>();
  const files = (await readdir(join(root, KIT, folder))).filter((f) => MEDIA.has(extname(f).toLowerCase()));
  for (const file of files.sort((a, b) => a.localeCompare(b, "en", { numeric: true }))) {
    const ext = extname(file).toLowerCase();
    const stem = basename(file, extname(file));
    const name = stem.startsWith(prefix) ? stem.slice(prefix.length) : stem;
    const key = ext === ".mp4" ? `${name} video` : name;
    const piece = found.get(key) ?? { name: key, files: [] };
    piece.files.push(`${KIT}/${folder}/${file}`);
    found.set(key, piece);
  }
  return [...found.values()];
}

export function group(all: Piece[]): Group[] {
  const byTitle = new Map<string, Piece[]>();
  for (const piece of all) {
    const title = GROUPS.find(([, match]) => match.test(piece.name))?.[0] ?? "More pieces";
    byTitle.set(title, [...(byTitle.get(title) ?? []), piece]);
  }
  return [...ORDER, "More pieces"].flatMap((title) => {
    const found = byTitle.get(title);
    return found ? [{ title, pieces: found }] : [];
  });
}

export type GuidePage = { slug: string; title: string; text: string };

export async function guidePages(root: string): Promise<GuidePage[]> {
  const files = (await readdir(join(root, KIT))).filter((f) => f.endsWith(".md") && !f.startsWith("."));
  const pages = await Promise.all(
    files.map(async (file) => {
      const text = await readFile(join(root, KIT, file), "utf8");
      const slug = basename(file, ".md");
      const title = slug === "README" ? "Start here" : (/^# (.+)$/m.exec(text)?.[1] ?? slug).replace(/^\d+\.\s*/, "");
      return { slug, title, text };
    }),
  );
  return pages.sort((a, b) => Number(b.slug === "README") - Number(a.slug === "README") || a.slug.localeCompare(b.slug));
}

export type Color = { name: string; hex: string; use: string };

/** Reads the color table in a look's guide page, so the page never holds a second copy of the values. */
export function colors(text: string): Color[] {
  return [...text.matchAll(/^\| ([^|]+) \| (#[0-9A-Fa-f]{6}) \| [^|]+ \| ([^|]+) \|$/gm)].map((m) => ({
    name: m[1]!.trim(),
    hex: m[2]!,
    use: m[3]!.trim(),
  }));
}
