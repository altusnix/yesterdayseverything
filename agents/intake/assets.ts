import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, utimesSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import type { Concept, Playlist } from "../../skills/concept-collector/scripts/schema.ts";
import { slugify } from "../shared/backlog.ts";

/** An entry in a playlist's rights.json. The asset-collector skill writes them, and has more fields than these. */
export interface AssetEntry {
  file: string; title: string; rights_statement: string; confirmed_by_user: boolean; ai_generated: boolean;
  episode?: string; concept?: string; /** Other concepts that share this one copy. */ also_for?: string[]; prompt?: string; asset_type?: string;
}
type Known = Pick<Concept, "slug" | "idea" | "title">;

// The same wording rules as judge() in skills/asset-collector/scripts/archives.py. Change them together.
const NEVER: readonly (readonly [RegExp, string])[] = [
  [/\bnon-?commercial|\b(by-)?nc(-|\b)/, "noncommercial only"],
  [/no-?\s?deriv|\bnd\b|-nd(-|\b)/, "no changes allowed"],
  [/editorial use only/, "editorial use only"],
  [/all rights reserved/, "all rights reserved"],
  [/rightsstatements\.org\/\w+\/inc/, "in copyright"],
];
const FREE = /public\s?domain|\bcc0\b|no known (copyright )?restriction|no known copyright|publicdomain\/(mark|zero)|\bpd-|u\.?s\.? government work|rightsstatements\.org\/\w+\/(noc-us|nkc)\b/;
const DOUBT = /not (in the )?public domain|may be (restricted|protected)|might be|rights status not evaluated|unless otherwise|except/;
const LICENSED = /\bcc[ -]by|creativecommons\.org\/licenses\/by/;

/** Why an asset can't be used, or null when it can. Robyn's confirmation clears unclear wording, never a ban. */
export function refusal(entry: AssetEntry): string | null {
  const words = (entry.rights_statement ?? "").toLowerCase();
  const banned = NEVER.find(([pattern]) => pattern.test(words));
  if (banned) return banned[1];
  if (entry.ai_generated && !entry.prompt?.trim()) return "AI-made, with no prompt logged";
  if (entry.confirmed_by_user === true || LICENSED.test(words) || (FREE.test(words) && !DOUBT.test(words))) return null;
  return words ? "rights wording is unclear, and Robyn hasn't confirmed it" : "no rights wording";
}

/** The concept a saved file belongs to: the one it names, then its file name, then its episode title. */
export function ownerOf(entry: AssetEntry, concepts: readonly Known[]): string | null {
  if (entry.concept) return entry.concept;
  const name = basename(entry.file);
  // The longest match wins, because one concept's name can start with another's.
  const [byName] = concepts.filter((c) => name.startsWith(`${c.slug}-`)).sort((a, b) => b.slug.length - a.slug.length);
  if (byName) return byName.slug;
  const title = slugify(entry.episode ?? "");
  return (title && concepts.find((c) => [c.slug, c.idea, slugify(c.title)].includes(title))?.slug) || null;
}

/** The playlist's folder in Playlists Assets, by its name or one of its other names. */
export function playlistFolder(assets: string, playlist: Playlist): string {
  const folders = existsSync(assets) ? readdirSync(assets, { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name) : [];
  for (const name of [playlist.name, playlist.id, ...playlist.otherNames]) {
    const match = folders.find((f) => slugify(f) === slugify(name));
    if (match) return join(assets, match);
  }
  throw new Error(`There's no folder for ${playlist.name} in ${assets}. Folders there now: ${folders.join(", ") || "none"}`);
}

export interface Sorted {
  use: AssetEntry[];
  refused: { file: string; why: string }[];
  /** Nothing says which video these are for. Robyn has to. */
  unmatched: string[];
}

/** Reads rights.json as it is now, and sorts out what this concept can use. */
export function sortAssets(folder: string, slug: string, concepts: readonly Known[], confirmed: readonly string[]): Sorted {
  const log = join(folder, "rights.json");
  const entries = existsSync(log) ? JSON.parse(readFileSync(log, "utf8")) as AssetEntry[] : [];
  const lost = confirmed.filter((file) => !entries.some((e) => e.file === file));
  if (lost.length) throw new Error(`Not in ${log}: ${lost.join(", ")}`);
  const result: Sorted = { use: [], refused: [], unmatched: [] };
  for (const entry of entries) {
    const owner = ownerOf(entry, concepts);
    if (!owner && !confirmed.includes(entry.file)) { result.unmatched.push(entry.file); continue; }
    if (owner && owner !== slug && !entry.also_for?.includes(slug)) {
      if (confirmed.includes(entry.file)) throw new Error(`${entry.file} was saved for ${owner}`);
      continue;
    }
    const from = resolve(folder, entry.file);
    const why = refusal(entry) ?? (!from.startsWith(resolve(folder) + sep) ? "its path is outside the playlist's folder" : !existsSync(from) ? "the file is missing" : null);
    if (why) result.refused.push({ file: entry.file, why });
    else result.use.push(entry);
  }
  return result;
}

/** Copies files into the episode's assets folder. Originals are only read. Returns how many were copied. */
export function copyAssets(folder: string, episode: string, entries: readonly AssetEntry[]): number {
  let copied = 0;
  for (const { file } of entries) {
    const from = resolve(folder, file);
    const to = join(episode, "assets", relative(folder, from));
    const { size, atime, mtime } = statSync(from);
    if (existsSync(to) && statSync(to).size === size && Math.abs(statSync(to).mtimeMs - mtime.getTime()) < 1000) continue;
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to, constants.COPYFILE_FICLONE); // on this Mac's disk, a clone takes no extra space
    utimesSync(to, atime, mtime);
    copied++;
  }
  return copied;
}
