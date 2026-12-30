import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { AssetTerm, Concept } from "./schema.ts";
import { readJson, slugify, writeJson } from "./store.ts";

// The asset library: what the asset searches found, and Robyn's marks on it. The finds are only read. Marks have their own file, so nothing else can overwrite them.

const HISTORY = "Search history";
export const MARKS = ["star", "used", "declined"] as const;
export type MarkName = (typeof MARKS)[number];
/** `star` is only set once Robyn has clicked it. Until then the review's suggestion shows. `used` is the date. */
export interface Mark { star?: boolean; used?: string; declined?: boolean }
/** By concept, then by asset, so a picture used in one video can still be free for another. */
export type Marks = Record<string, Record<string, Mark>>;

interface Row {
  uid: string; title: string; creator: string; date: string; collection: string; url: string; rights: string; status: string; kind: string; type?: string;
  fit?: string; fit_why?: string; keywords?: string[]; uses: string[]; width: number; height: number; thumb_file?: string | null;
  found_by: { term: string; archive: string; asset?: string }[];
}
interface SavedRun { id: string; at: string; episode: string; playlist: string; concept: { slug?: string }; results: Row[] }
export interface Asset extends Row {
  /** The concept it was found for. When the site doesn't have that concept, it's the name the search used. */
  concept: string; episode: string; playlistName: string; type: string; savedAs: string | null; credit: string | null; preview: { from: string; name: string } | null; mark: Mark;
  suggested: boolean; alsoUsedIn: string[];
}

export const historyFiles = (folder: string) => [join(folder, HISTORY, "history.json"), join(folder, HISTORY, "marks.json")];
export const readMarks = (folder: string): Marks => (existsSync(historyFiles(folder)[1]!) ? readJson<Marks>(join(folder, HISTORY), "marks.json") : {});

/** What a find counts as right now. Robyn's own star wins over the suggestion, and declining wins over both. */
export const isTop = (a: Pick<Asset, "mark" | "suggested">) => !a.mark.declined && (a.mark.star ?? a.suggested);
export const isHidden = (a: Pick<Asset, "mark" | "fit" | "suggested">) => Boolean(a.mark.declined) || (a.fit === "off" && !a.mark.star && !a.mark.used);

export function loadLibrary(folder: string | undefined): Asset[] {
  if (!folder || !existsSync(historyFiles(folder)[0]!)) return [];
  const home = join(folder, HISTORY);
  const history = readJson<{ runs: string[]; items: Record<string, { saved_as?: string }> }>(home, "history.json");
  const marks = readMarks(folder);
  const credits = new Map<string, Record<string, string>>();
  const creditFor = (savedAs: string): string | null => {
    const playlist = savedAs.split("/")[0]!;
    if (!credits.has(playlist)) {
      const log = existsSync(join(folder, playlist, "rights.json")) ? readJson<{ file: string; on_screen_credit: string }[]>(join(folder, playlist), "rights.json") : [];
      credits.set(playlist, Object.fromEntries(log.map((entry) => [`${playlist}/${entry.file}`, entry.on_screen_credit])));
    }
    return credits.get(playlist)![savedAs] ?? null;
  };
  const found = new Map<string, Asset>();
  for (const id of history.runs) {
    const dir = join(home, "runs", basename(id));
    if (!existsSync(join(dir, "run.json"))) continue;
    const run = readJson<SavedRun>(dir, "run.json");
    // Searches made before concepts had their own folder only have the topic's title, which is what a concept's short name comes from.
    const concept = run.concept.slug ?? slugify(run.episode);
    for (const row of run.results) {
      const key = `${concept} ${row.uid}`;
      const old = found.get(key);
      const savedAs = history.items[row.uid]?.saved_as ?? null;
      const picture = row.thumb_file && /^thumbs\/\d+\.(jpg|png|gif|webp)$/.test(row.thumb_file) && existsSync(join(dir, row.thumb_file)) ? row.thumb_file : null;
      const fit = row.fit ?? old?.fit;
      found.set(key, {
        ...row, ...(fit && { fit }), ...((row.fit_why ?? old?.fit_why) && { fit_why: row.fit_why ?? old?.fit_why }),
        found_by: [...(old?.found_by ?? []), ...row.found_by],
        concept, episode: run.episode, playlistName: run.playlist, type: row.type ?? "Not set", savedAs, credit: savedAs && creditFor(savedAs),
        preview: picture ? { from: join(dir, picture), name: `${basename(id)}-${basename(picture)}` } : old?.preview ?? null,
        mark: marks[concept]?.[row.uid] ?? {}, suggested: fit === "proves", alsoUsedIn: [],
      });
    }
  }
  const rank = (a: Asset) => (isHidden(a) ? 4 : isTop(a) ? 0 : a.savedAs ? (a.fit === "off" ? 2 : 1) : 3);
  const all = [...found.values()].map((a) => ({ ...a, alsoUsedIn: Object.keys(marks).filter((c) => c !== a.concept && marks[c]![a.uid]?.used) }));
  return all.map((a, i) => ({ a, i })).sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i).map(({ a }) => a);
}

const words = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
/** The thing on the concept's asset list a find is for. Older searches didn't say, so their words are compared and the longest match wins. */
export function listItem(asset: Asset, list: AssetTerm[]): AssetTerm | undefined {
  const named = asset.found_by.find((h) => h.asset)?.asset;
  if (named) return list.find((item) => item.term === named);
  const about = words([asset.title, ...(asset.keywords ?? [])].join(" "));
  const score = (item: AssetTerm) => Math.max(...[item.term, item.backup].map((t) => { const all = [...words(t)]; return all.every((w) => about.has(w)) ? all.length : 0; }));
  return list.map((item) => ({ item, n: score(item) })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]?.item;
}

/** Saves one click. Throws if it isn't about a find that's really there. */
export function setMark(folder: string, date: string, { concept, uid, mark, on }: { concept: string; uid: string; mark: MarkName; on: boolean }): Mark {
  if (!MARKS.includes(mark) || typeof on !== "boolean") throw new Error("That isn't a mark the library uses");
  if (!loadLibrary(folder).some((a) => a.concept === concept && a.uid === uid)) throw new Error("That asset isn't in the library");
  const marks = readMarks(folder);
  const now: Mark = { ...marks[concept]?.[uid] };
  if (mark === "star") now.star = on;
  else if (mark === "used") { if (on) now.used = date; else delete now.used; }
  else if (on) now.declined = true;
  else delete now.declined;
  writeJson(join(folder, HISTORY), "marks.json", { ...marks, [concept]: { ...marks[concept], [uid]: now } });
  return now;
}
